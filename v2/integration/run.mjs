// Opt-in, standalone real local Auth/PostgREST acceptance. No hosted calls or resets.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {createLocalV2Client,createAuthService} from '../auth/local-client.mjs';
import {createLocalWorkspaceService} from '../workspace/data.mjs';
import {validateRun,verifyDocker,localFetch} from './guard.mjs';
const log=name=>console.log(`PASS ${name}`);
const ok=(result,label)=>{if(result.error)throw Error(`${label} failed (${String(result.error.code||result.error.status||'unknown')}).`);return result.data;};
const denied=(r,label,codes=['42501'])=>{assert.ok(r.error&&codes.includes(String(r.error.code)),`${label}: expected explicit denial`);};
const inaccessible=(r,label)=>{if(r.error){denied(r,label);return;}assert.ok(Array.isArray(r.data)&&r.data.length===0,`${label}: unexpected accessible record`);};
async function main(){
 const {url,publicKey,adminKey}=validateRun(process.env,process.argv.slice(2));verifyDocker();
 // Global fetch guard also blocks redirects and times out individual requests.
 const sdk=(u,k,opts={})=>createClient(u,k,{...opts,global:{...opts.global,fetch:localFetch()}});
 const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
 const anon=sdk(url,publicKey,opts);const admin=sdk(url,adminKey,opts);
 const users=[];const tag=randomUUID();const password=randomBytes(24).toString('base64url')+'aA1!';
 const ids={pA:randomUUID(),pB:randomUUID(),tA:randomUUID(),tB:randomUUID(),bad:randomUUID()};
 const account=async label=>{const email=`taskflow-${tag}-${label}@example.invalid`;const {user}=ok(await admin.auth.admin.createUser({email,password,email_confirm:true}),`Create fictional ${label}`);assert.ok(user?.id&&user.email_confirmed_at);const client=createLocalV2Client(sdk,{url,key:publicKey});const auth=createAuthService(client);users.push({user,client,auth,email});assert.equal((await auth.signIn(email,password)).id,user.id);return {user,client,auth,email,service:createLocalWorkspaceService(sdk,client,{url,key:publicKey,ownerId:user.id})};};
 let passed=false;
 try{
  for(const table of ['projects','tasks']){denied(await anon.from(table).select('id').limit(1),`Anonymous ${table} read`);denied(await anon.from(table).insert(table==='projects'?{id:ids.bad,name:'Denied synthetic'}:{id:ids.bad,title:'Denied synthetic'}),`Anonymous ${table} insert`);denied(await anon.from(table).update(table==='projects'?{name:'Denied synthetic'}:{title:'Denied synthetic'}).eq('id',ids.bad),`Anonymous ${table} update`);denied(await anon.from(table).delete().eq('id',ids.bad),`Anonymous ${table} delete`);}
  log('anonymous reads, inserts, updates and deletes denied');
  const signup=await anon.auth.signUp({email:`taskflow-${tag}-signup@example.invalid`,password});assert.ok(signup.error?.code==='signup_disabled','Public registration unexpectedly available or signup denial unverified');log('public signup disabled');
  const a=await account('a'),b=await account('b');assert.notEqual(a.user.id,b.user.id);const wrong=createAuthService(createLocalV2Client(sdk,{url,key:publicKey}));await assert.rejects(wrong.signIn(a.email,'Wrong-fictional-password-1!'),/Authentication failed/);log('two confirmed fictional Auth users sign in');
  const pa=await a.service.createProject({id:ids.pA,name:'Synthetic client A'});const pb=await b.service.createProject({id:ids.pB,name:'Synthetic client B'});assert.equal(pa.owner_id,a.user.id);assert.equal(pb.owner_id,b.user.id);
  await a.service.createTask({id:ids.tA,title:'Synthetic task A',project_id:ids.pA,due_date:'2026-12-31'});await b.service.createTask({id:ids.tB,title:'Synthetic task B',project_id:ids.pB});
  assert.equal((await a.service.updateTask(ids.tA,{status:'done',priority:'high',title:'Synthetic revised A'})).status,'done');assert.equal((await b.service.updateProject(ids.pB,{name:'Synthetic revised B'})).name,'Synthetic revised B');log('real adapter project/task create and update');
  // Direct REST requests intentionally omit adapter ownership filters to exercise RLS.
  for(const [actor,otherProject,otherTask] of [[a,ids.pB,ids.tB],[b,ids.pA,ids.tA]]){
   for(const [table,id,patch] of [['projects',otherProject,{name:'Denied edit'}],['tasks',otherTask,{title:'Denied edit'}]]){
    inaccessible(await actor.client.from(table).select('id').eq('id',id),'Cross-owner read');inaccessible(await actor.client.from(table).update(patch).eq('id',id).select('id'),'Cross-owner update');inaccessible(await actor.client.from(table).delete().eq('id',id).select('id'),'Cross-owner delete');
   }
   denied(await actor.client.from('tasks').insert({id:ids.bad,title:'Denied spoof',owner_id:actor===a?b.user.id:a.user.id}),'Spoof owner');
   denied(await actor.client.from('tasks').insert({id:ids.bad,title:'Denied cross project',project_id:otherProject}),'Cross-owner project',['23503']);
  }
  assert.equal((await a.service.listTasks()).find(t=>t.id===ids.tA)?.title,'Synthetic revised A');assert.equal((await b.service.listTasks()).find(t=>t.id===ids.tB)?.title,'Synthetic task B');assert.ok(!(await a.service.listTasks()).some(t=>t.id===ids.tB));assert.ok(!(await b.service.listProjects()).some(p=>p.id===ids.pA));log('direct API cross-user read/update/delete and owner/FK attacks blocked');
  denied(await a.client.from('tasks').update({owner_id:b.user.id}).eq('id',ids.tA),'Immutable owner');denied(await a.client.from('tasks').insert({id:ids.tA,title:'Duplicate synthetic'}),'Duplicate UUID',['23505']);denied(await a.client.from('projects').delete().eq('id',ids.pA),'Referenced project deletion',['23503','23001']);log('immutable ownership, duplicate ID and referenced project protected');
  const refreshed=ok(await a.client.auth.refreshSession(),'Refresh session');assert.equal(refreshed.user?.id,a.user.id);assert.equal((await a.auth.currentUser()).id,a.user.id);
  await a.auth.signOut();await assert.rejects(a.service.listTasks(),/session changed or is unavailable/);assert.equal((await a.auth.signIn(a.email,password)).id,a.user.id);assert.equal((await a.service.listTasks()).find(t=>t.id===ids.tA)?.title,'Synthetic revised A');log('refresh, logout denial and persistence across sign-in');
  // Cleanup exact synthetic records using the owning user adapters, never bulk deletion.
  for(const [account,p,t] of [[a,ids.pA,ids.tA],[b,ids.pB,ids.tB]]){await account.service.deleteTask(t);await account.service.deleteProject(p);assert.ok(!(await account.service.listTasks()).some(x=>x.id===t));assert.ok(!(await account.service.listProjects()).some(x=>x.id===p));await account.auth.signOut();}
  for(const account of users)ok(await admin.auth.admin.deleteUser(account.user.id),'Remove fictional account');log('own-record deletes and exact fictional account cleanup');passed=true;
 }finally{for(const {client} of users)client.auth.stopAutoRefresh();if(!passed)console.error('Gate did not pass. Disposable synthetic records may remain; inspect this local stack only. Do not reset or alter a hosted database.');}
 console.log('REAL LOCAL INTEGRATION GATE PASSED. Browser and recovery/invitation gates remain separate.');
}
main().catch(err=>{console.error('INTEGRATION GATE NOT PASSED:',err instanceof Error?err.message:'Unknown error');process.exitCode=1;});

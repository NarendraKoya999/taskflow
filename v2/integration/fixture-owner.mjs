// Local fictional fixtures only. Admin credentials cannot enter this helper.
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {validateLocalConfig} from '../auth/local-client.mjs';
import {localFetch} from './guard.mjs';
const fictional=/^taskflow-(?:export|delete)-[a-f0-9-]{36}-[ab]@example\.invalid$/;
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const ok=r=>{if(r.error)throw Error('Local fixture owner API rejected request');return r.data;};
export async function withLocalFixtureOwner({url,publicKey,user,password},work,sdk=createClient){
 validateLocalConfig(url,publicKey);
 if(!uuid.test(user?.id||'')||!fictional.test(user.email||'')||typeof password!=='string'||!password)throw Error('Expected exact fictional owner');
 const client=sdk(url,publicKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:localFetch()}});
 let session=false;
 try{
  const signed=ok(await client.auth.signInWithPassword({email:user.email,password}));
  session=Boolean(signed?.session);
  assert.equal(signed?.user?.id,user.id);assert.equal(signed?.session?.user?.id,user.id);assert.ok(signed.user.email_confirmed_at);
  const verified=ok(await client.auth.getUser()).user;
  assert.equal(verified?.id,user.id);assert.ok(verified.email_confirmed_at);
  return await work(client);
 }finally{if(session)ok(await client.auth.signOut({scope:'local'}));}
}
function checkRows(rows,owner,ids){
 assert.ok(Array.isArray(rows));assert.deepEqual(rows.map(x=>x.id).sort(),[...ids].sort());
 assert.ok(rows.every(x=>x.owner_id===owner));
}
function rejectSystemFields(row){for(const key of ['owner_id','created_at','updated_at'])assert.ok(!Object.hasOwn(row,key));}
export async function seedOwnedWorkspace(client,owner,project,tasks){
 rejectSystemFields(project);for(const task of tasks)rejectSystemFields(task);
 checkRows(ok(await client.from('projects').insert(project).select('id,owner_id')),owner,[project.id]);
 checkRows(ok(await client.from('tasks').insert(tasks).select('id,owner_id')),owner,tasks.map(x=>x.id));
}
export async function removeOwnedWorkspace(client,owner,project,tasks){
 const ids=tasks.map(x=>x.id);
 checkRows(ok(await client.from('tasks').delete().eq('owner_id',owner).in('id',ids).select('id,owner_id')),owner,ids);
 checkRows(ok(await client.from('projects').delete().eq('owner_id',owner).eq('id',project.id).select('id,owner_id')),owner,[project.id]);
}

// Disposable real API/browser test. No production access or real user data.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {createClient} from '@supabase/supabase-js';
import {validateRun,verifyDocker,localFetch} from './guard.mjs';
import {serve} from '../ui/serve.mjs';
import {withLocalFixtureOwner, seedOwnedWorkspace, removeOwnedWorkspace} from './fixture-owner.mjs';
let phase='local preflight';
const ok=r=>{if(r.error)throw Error('Local API rejected request');return r.data;};
const pass=s=>console.log('PASS '+s);
async function main(){
 const {url,publicKey,adminKey}=validateRun(process.env,process.argv.slice(2));verifyDocker();
 const admin=createClient(url,adminKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:localFetch()}});
 let server,browser,passed=false;const users=[];const tag=randomUUID(),password=randomBytes(24).toString('base64url')+'aA1!';
 try{
  phase='seed exact fictional accounts';
  for(const label of ['a','b']){
   const email='taskflow-export-'+tag+'-'+label+'@example.invalid';
   const {user}=ok(await admin.auth.admin.createUser({email,password,email_confirm:true}));assert.ok(user?.email_confirmed_at);users.push({email,id:user.id});
  }
  const [a,b]=users;
  for(const [user,count] of [[a,101],[b,1]]){
   user.project={id:randomUUID(),name:'Export project '+user.id};
   user.tasks=Array.from({length:count},(_,i)=>({id:randomUUID(),project_id:user.project.id,title:'Export task '+user.id+' '+i,status:'todo',priority:'medium',due_date:'2026-12-23'}));
   await withLocalFixtureOwner({url,publicKey,user,password},client=>seedOwnedWorkspace(client,user.id,user.project,user.tasks));
  }
  phase='browser startup';
  server=await serve({port:0,key:publicKey});const origin='http://127.0.0.1:'+server.address().port;
  const env={...process.env};delete env.TASKFLOW_V2_LOCAL_ADMIN_KEY;
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),env});
  const context=await browser.newContext({acceptDownloads:true,serviceWorkers:'block'});const foreign=[];
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(![origin,url].includes(u.origin)){foreign.push(u.origin);return route.abort();}return route.continue();});
  const page=await context.newPage();const button=name=>page.getByRole('button',{name,exact:true});
  const heading=name=>page.getByRole('heading',{name,exact:true});
  const login=async user=>{await heading('Sign in to TaskFlow').waitFor();await page.getByLabel('Email',{exact:true}).fill(user.email);await page.getByLabel('Password',{exact:true}).fill(password);await button('Sign in').click();await heading('All projects').waitFor();await button('Export my data').and(page.locator('button:enabled')).waitFor();};
  const logout=async()=>{await button('Sign out').click();await heading('Sign in to TaskFlow').waitFor();assert.equal(await button('Export my data').count(),0);};
  const download=async()=>{const [file]=await Promise.all([page.waitForEvent('download'),button('Export my data').click()]);assert.equal(file.suggestedFilename(),'taskflow-workspace.json');const data=JSON.parse(await readFile(await file.path(),'utf8'));await file.delete();return data;};
  const check=(data,user)=>{
   assert.deepEqual(Object.keys(data).sort(),['exported_at','format','projects','tasks','version']);
   assert.equal(data.format,'taskflow-workspace');assert.equal(data.version,1);assert.ok(Number.isFinite(Date.parse(data.exported_at)));
   assert.deepEqual(data.projects.map(x=>x.id),[user.project.id]);assert.equal(data.projects[0].name,user.project.name);
   assert.deepEqual(data.tasks.map(x=>x.id).sort(),user.tasks.map(x=>x.id).sort());
   for(const row of data.projects)assert.deepEqual(Object.keys(row).sort(),['created_at','id','name','updated_at']);
   for(const row of data.tasks){assert.deepEqual(Object.keys(row).sort(),['created_at','due_date','id','priority','project_id','status','title','updated_at']);const expected=user.tasks.find(t=>t.id===row.id);for(const k of ['title','project_id','status','priority','due_date'])assert.equal(row[k],expected[k]);}
   assert.ok(!JSON.stringify(data).includes(password));assert.ok(!JSON.stringify(data).includes(adminKey));
  };
  await page.goto(origin);assert.equal(await button('Export my data').count(),0);
  phase='A export across page boundary';await login(a);check(await download(),a);pass('owner A exports all 101 tasks and project; no authentication fields');
  phase='account switch isolation';await logout();await login(b);check(await download(),b);await logout();pass('owner B exports only its own records; export hidden when signed out');
  phase='no mutation and cleanup';
  for(const user of users){
   const rows=ok(await admin.from('tasks').select('id').eq('owner_id',user.id));assert.deepEqual(rows.map(x=>x.id).sort(),user.tasks.map(x=>x.id).sort());
   assert.deepEqual(ok(await admin.from('projects').select('id').eq('owner_id',user.id)),[{id:user.project.id}]);
   await withLocalFixtureOwner({url,publicKey,user,password},client=>removeOwnedWorkspace(client,user.id,user.project,user.tasks));
   assert.deepEqual(ok(await admin.from('tasks').select('id').eq('owner_id',user.id)),[]);
   assert.deepEqual(ok(await admin.from('projects').select('id').eq('owner_id',user.id)),[]);
   ok(await admin.auth.admin.deleteUser(user.id,false));
  }
  assert.deepEqual(foreign,[]);pass('export does not change records; exact synthetic accounts cleaned up; local network only');passed=true;
 }finally{await browser?.close();if(server)await new Promise(r=>server.close(r));if(!passed&&users.length)console.error('Only disposable synthetic records may remain; never reset hosted data.');}
 console.log('REAL LOCAL PRIVACY EXPORT GATE PASSED. Account deletion, privacy policy and hosted gates remain separate.');
}
main().catch(()=>{console.error('REAL LOCAL PRIVACY EXPORT GATE NOT PASSED: '+phase+'.');process.exitCode=1;});

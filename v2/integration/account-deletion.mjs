// Real disposable local API/browser acceptance; never run against hosted data.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDeletionLedger} from '../privacy/deletion-ledger.mjs';
import {chromium} from '@playwright/test';
import {createClient} from '@supabase/supabase-js';
import {validateRun,verifyDocker,localFetch,PROJECT} from './guard.mjs';
import {createDeletionHandler} from '../ui/delete-account.mjs';
import {serve} from '../ui/serve.mjs';
import {withLocalFixtureOwner, seedOwnedWorkspace} from './fixture-owner.mjs';
const args=process.argv.slice(2);
const ledgerMode=args.length===2&&args[0]==='--run-disposable'&&args[1]==='--with-ledger';
let phase='local preflight';
const ok=r=>{if(r.error)throw Error('Local API rejected request');return r.data;};
const pass=s=>console.log('PASS '+s);
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:localFetch()}};
async function main(){
 const config=validateRun(process.env,ledgerMode?['--run-disposable']:args);verifyDocker();
 const {url,publicKey,adminKey}=config;
 phase='local account-deletion schema checkpoint';
 const sql="select conname||':'||confdeltype::text||':'||condeferrable::text from pg_constraint where conrelid in ('public.projects'::regclass,'public.tasks'::regclass) and conname in ('projects_owner_id_fkey','tasks_owner_id_fkey','tasks_project_id_owner_id_fkey') order by conname";
 const result=execFileSync('docker',['exec','supabase_db_'+PROJECT,'psql','-U','postgres','-d','postgres','-Atc',sql],{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:10000}).trim().split(/\r?\n/);
 assert.deepEqual(result,['projects_owner_id_fkey:c:false','tasks_owner_id_fkey:c:false','tasks_project_id_owner_id_fkey:a:true']);
 const admin=createClient(url,adminKey,opts);let server,browser,ledgerDir,witnessDir,ledgerConfig,ledger,initial,complete,passed=false;const users=[];
 const tag=randomUUID(),password=randomBytes(24).toString('base64url')+'aA1!';
 try{
  phase='seed exact fictional accounts';
  for(const label of ['a','b']){
   const email='taskflow-delete-'+tag+'-'+label+'@example.invalid';
   const {user}=ok(await admin.auth.admin.createUser({email,password,email_confirm:true}));assert.ok(user.email_confirmed_at);
   const p={id:randomUUID(),name:'Deletion test project '+label};
   const tasks=[{id:randomUUID(),project_id:p.id,title:'Deletion test assigned '+label},{id:randomUUID(),project_id:null,title:'Deletion test unassigned '+label}];
   const fixture={email,id:user.id,p,tasks};users.push(fixture);
   await withLocalFixtureOwner({url,publicKey,user:fixture,password},client=>seedOwnedWorkspace(client,user.id,p,tasks));
  }
  const [a,b]=users;
  async function intact(user){
   assert.deepEqual(ok(await admin.from('projects').select('id').eq('owner_id',user.id)),[{id:user.p.id}]);
   assert.deepEqual(ok(await admin.from('tasks').select('id').eq('owner_id',user.id)).map(t=>t.id).sort(),user.tasks.map(t=>t.id).sort());
   assert.equal(ok(await admin.auth.admin.getUserById(user.id)).user.id,user.id);
  }
  const other=createClient(url,publicKey,opts);
  const old=ok(await other.auth.signInWithPassword({email:a.email,password})).session;
  phase='browser and endpoint guards';
  if(ledgerMode){
   ledgerDir=await mkdtemp(join(tmpdir(),'tf-ledger-endpoint-'));witnessDir=await mkdtemp(join(tmpdir(),'tf-ledger-witness-'));
   ledgerConfig={journal:join(ledgerDir,'journal.jsonl'),witness:join(witnessDir,'witness.jsonl'),key:randomBytes(32),ledgerId:randomUUID()};
   ledger=createDeletionLedger(ledgerConfig);initial=await ledger.initialize();
  }
  server=await serve({port:0,key:publicKey,deletionHandler:ledgerMode?createDeletionHandler(config,createClient,{ledger,checkpoint:initial}):createDeletionHandler(config)});
  const origin='http://127.0.0.1:'+server.address().port;
  const request=(token,body,source=origin)=>fetch(origin+'/account/delete',{method:'POST',headers:{Origin:source,'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),redirect:'error'});
  assert.equal((await request(old.access_token,{password,confirmation:'DELETE',ownerId:b.id})).status,400);
  assert.equal((await request(old.access_token,{password,confirmation:'DELETE'},'https://example.invalid')).status,400);
  assert.equal((await request('invalid',{password,confirmation:'DELETE'})).status,401);
  const configBody=await (await fetch(origin+'/config.json')).json();assert.deepEqual(configBody,{key:publicKey,deletionEnabled:true});
  const bundle=await (await fetch(origin+'/app.js')).text();assert.ok(!bundle.includes(adminKey));if(ledgerMode){assert.ok(!bundle.includes(ledgerConfig.key.toString('hex')));assert.deepEqual(await ledger.checkpoint(),initial);}await intact(a);await intact(b);
  pass('cross-origin, anonymous and target-ID injection denied; no admin key in browser');
  phase='browser confirmation and password';
  const env={...process.env};delete env.TASKFLOW_V2_LOCAL_ADMIN_KEY;
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),env});
  const context=await browser.newContext({serviceWorkers:'block'});const foreign=[];
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(![origin,url].includes(u.origin)){foreign.push(u.origin);return route.abort();}return route.continue();});
  const page=await context.newPage();const button=name=>page.getByRole('button',{name,exact:true});const heading=name=>page.getByRole('heading',{name,exact:true});
  const login=async user=>{await heading('Sign in to TaskFlow').waitFor();await page.getByLabel('Email',{exact:true}).fill(user.email);await page.getByLabel('Password',{exact:true}).fill(password);await button('Sign in').click();await heading('All projects').waitFor();await button('Export my data').and(page.locator('button:enabled')).waitFor();};
  const submit=async (pw,word)=>{await page.getByLabel('Current password',{exact:true}).fill(pw);await page.getByLabel('Type DELETE to confirm',{exact:true}).fill(word);await button('Permanently delete my account').click();};
  await page.goto(origin);await login(a);await page.getByText('Delete account permanently',{exact:true}).click();
  await submit(password,'cancel');await page.getByText('Enter your password and type DELETE to continue.',{exact:true}).waitFor();
  await submit('wrong-password','DELETE');await page.getByText('Deletion denied. Confirm your current password and try again.',{exact:true}).waitFor();await intact(a);await intact(b);
  if(ledgerMode)assert.deepEqual(await ledger.checkpoint(),initial);
  pass('incorrect confirmation and password do not delete either account');
  phase='confirmed deletion and independent readback';
  await submit(password,'DELETE');await page.getByText('Account permanently deleted.',{exact:true}).waitFor();await heading('Sign in to TaskFlow').waitFor();
  assert.equal(await page.getByText(a.tasks[0].title,{exact:true}).count(),0);
  for(const table of ['tasks','projects'])assert.deepEqual(ok(await admin.from(table).select('id').eq('owner_id',a.id)),[]);
  const gone=await admin.auth.admin.getUserById(a.id);assert.ok(gone.error);assert.equal(gone.data?.user??null,null);await intact(b);
  pass('confirmed account, assigned and unassigned tasks, and projects removed; B unchanged');
  if(ledgerMode){
   const reopened=createDeletionLedger(ledgerConfig);complete=await reopened.checkpoint();assert.equal(complete.seq,2);
   assert.deepEqual(await reopened.restorePlan({expected:complete,owners:[a.id,b.id]}),[a.id]);
   const journal=await readFile(ledgerConfig.journal,'utf8');for(const secret of [a.id,b.id,a.email,b.email,password,adminKey])assert.ok(!journal.includes(secret));
   pass('durable intent and completion survive service reopening; exact owner only and no raw secrets or identity');
  }
  phase='old credential, refresh and access token denial';
  const stale=createClient(url,publicKey,{accessToken:async()=>old.access_token,global:{fetch:localFetch()}});
  for(const table of ['tasks','projects']){const response=await stale.from(table).select('id');assert.ok(response.error||response.data?.length===0);}
  assert.ok((await stale.from('tasks').insert({id:randomUUID(),title:'Denied stale task'})).error);
  assert.ok((await stale.from('projects').insert({id:randomUUID(),name:'Denied stale project'})).error);
  assert.ok((await other.auth.refreshSession({refresh_token:old.refresh_token})).error);
  assert.ok((await other.auth.signInWithPassword({email:a.email,password})).error);
  assert.equal((await request(old.access_token,{password,confirmation:'DELETE'})).status,401);
  if(ledgerMode)assert.deepEqual(await ledger.checkpoint(),complete);
  pass('deleted credentials, refresh, stale-token writes and replay denied');
  phase='surviving account sign-in and exact cleanup';
  await page.reload();await login(b);await heading(b.tasks[0].title).waitFor();assert.equal(await heading(a.tasks[0].title).count(),0);await button('Sign out').click();await heading('Sign in to TaskFlow').waitFor();
  await intact(b);ok(await admin.auth.admin.deleteUser(b.id,false));
  for(const table of ['tasks','projects'])assert.deepEqual(ok(await admin.from(table).select('id').eq('owner_id',b.id)),[]);
  assert.deepEqual(foreign,[]);pass('surviving account works; exact synthetic cleanup and local network only');passed=true;
 }finally{await browser?.close();if(server)await new Promise(r=>server.close(r));if(!passed&&users.length)console.error('Only disposable synthetic records may remain. Never reset or alter hosted data.');for(const dir of [ledgerDir,witnessDir].filter(Boolean))await rm(dir,{recursive:true,force:true});}
 console.log(ledgerMode?'REAL LOCAL LEDGER-BACKED ACCOUNT DELETION GATE PASSED. Hosted independent storage, recovery after actual process failure and retention remain separate.':'REAL LOCAL ACCOUNT DELETION GATE PASSED. Backup retention, privacy policy and hosted gates remain separate.');
}
main().catch(()=>{console.error((ledgerMode?'REAL LOCAL LEDGER-BACKED ACCOUNT DELETION GATE NOT PASSED: ':'REAL LOCAL ACCOUNT DELETION GATE NOT PASSED: ')+phase+'.');process.exitCode=1;});

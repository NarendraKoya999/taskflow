// Real Chromium idle refresh and revocation acceptance; no hosted fallback.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {chromium} from '@playwright/test';
import {createClient} from '@supabase/supabase-js';
import {validateRun,localFetch} from './guard.mjs';
import {verifyExpiryDocker} from './expiry-guard.mjs';
import {serve} from '../ui/serve.mjs';
let phase='preflight';
const ok=r=>{if(r.error)throw Error('Local Auth/DB request failed');return r.data;};
const pass=s=>console.log('PASS '+s);
async function main(){
 const {url,publicKey,adminKey}=validateRun(process.env,process.argv.slice(2));verifyExpiryDocker();
 const sdk=key=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:localFetch()}});
 const admin=sdk(adminKey),tag=randomUUID(),email='taskflow-session-'+tag+'@example.invalid',password=randomBytes(24).toString('base64url')+'aA1!',title='Private idle test '+tag.slice(0,8);
 let server,browser,id,taskId,passed=false;
 try{
  phase='browser startup';server=await serve({port:0,key:publicKey});const origin='http://127.0.0.1:'+server.address().port;
  const env={...process.env};delete env.TASKFLOW_V2_LOCAL_ADMIN_KEY;browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),env});
  const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});const foreign=[];
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(![url,origin].includes(u.origin)){foreign.push(u.origin);return r.abort();}return r.continue();});
  ctx.on('request',r=>{const u=new URL(r.url());if(![url,origin].includes(u.origin))foreign.push(u.origin);});
  const page=await ctx.newPage();const heading=name=>page.getByRole('heading',{name,exact:true});const button=name=>page.getByRole('button',{name,exact:true});
  phase='create confirmed fictional user and sign in';id=ok(await admin.auth.admin.createUser({email,password,email_confirm:true})).user.id;
  const login=async()=>{await heading('Sign in to TaskFlow').waitFor();await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await button('Sign in').click();await heading('All projects').waitFor();await button('Refresh').and(page.locator('button:enabled')).waitFor();};
  await page.goto(origin);await login();await page.getByLabel('Task title',{exact:true}).fill(title);await button('Create task').click();await heading(title).waitFor();
  const rows=ok(await admin.from('tasks').select('id,title').eq('owner_id',id));assert.equal(rows.length,1);assert.equal(rows[0].title,title);taskId=rows[0].id;pass('real browser sign-in and private task persisted');
  phase='idle automatic refresh';console.log('Waiting for automatic refresh with temporary 180-second JWT lifetime...');
  await page.waitForResponse(r=>{const u=new URL(r.url());return u.origin===url&&u.pathname==='/auth/v1/token'&&u.searchParams.get('grant_type')==='refresh_token'&&r.status()===200;},{timeout:210000});
  await heading(title).waitFor();assert.equal(await heading('Sign in to TaskFlow').count(),0);pass('idle browser refresh succeeds without losing private data');
  phase='external session revocation and idle UI clear';const other=sdk(publicKey);assert.equal(ok(await other.auth.signInWithPassword({email,password})).user.id,id);ok(await other.auth.signOut({scope:'global'}));console.log('Waiting for browser to detect revoked session...');
  await heading('Sign in to TaskFlow').waitFor({timeout:240000});assert.equal(await heading(title).count(),0);assert.equal(await page.getByText(title,{exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'Create task'}).count(),0);pass('revoked session causes idle browser to hide private data and editing');
  phase='fresh sign-in after session loss and exact cleanup';await login();await heading(title).waitFor();page.once('dialog',d=>d.accept());await button('Delete '+title).click();await heading(title).waitFor({state:'detached'});assert.deepEqual(ok(await admin.from('tasks').select('id').eq('id',taskId)),[]);await button('Sign out').click();await heading('Sign in to TaskFlow').waitFor();assert.deepEqual(foreign,[]);ok(await admin.auth.admin.deleteUser(id));passed=true;pass('fresh sign-in restores exact data, logout clears UI and fictional account removed');
 }finally{await browser?.close();if(server)await new Promise(r=>server.close(r));if(!passed&&id)console.error('Disposable synthetic account/task may remain; never reset hosted data.');}
 console.log('REAL LOCAL BROWSER SESSION GATE PASSED. Production inactivity policy, privacy and hosted gates remain separate.');
}
main().catch(()=>{console.error('REAL LOCAL BROWSER SESSION GATE NOT PASSED: '+phase+'.');process.exitCode=1;});

// Real local browser invitation/recovery, using exact synthetic recipient only.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {chromium} from '@playwright/test';
import {createClient} from '@supabase/supabase-js';
import {validateRun,localFetch} from './guard.mjs';
import {verifyMailDocker,CALLBACK,mailSearchPath,recipientMessages} from './mail-guard.mjs';
import {capture,getMail} from './mail-capture.mjs';
import {serve} from '../ui/serve.mjs';
let phase='preflight';
const ok=r=>{if(r.error)throw Error('Local Auth operation failed');return r.data;};
const pass=message=>console.log('PASS '+message);
const pw=()=>randomBytes(24).toString('base64url')+'aA1!';
async function main(){
 const {url,publicKey,adminKey}=validateRun(process.env,process.argv.slice(2));verifyMailDocker();
 const origin=new URL(CALLBACK).origin;
 const sdk=key=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:'implicit'},global:{fetch:localFetch()}});
 const admin=sdk(adminKey),mailbox='taskflow-mail-'+randomUUID(),email=mailbox+'@example.invalid',original=pw(),replacement=pw(),seen=new Set();
 let server,browser,id,passed=false;
 try{
  phase='fixed loopback browser startup';server=await serve({port:3001,key:publicKey});
  const env={...process.env};delete env.TASKFLOW_V2_LOCAL_ADMIN_KEY;
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),env});
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:375,height:812}});
  const foreign=[];await context.route('**/*',r=>{const target=new URL(r.request().url());if(![origin,url].includes(target.origin)){foreign.push(target.origin);return r.abort();}return r.continue();});
  context.on('request',r=>{const target=new URL(r.url());if(![origin,url].includes(target.origin))foreign.push(target.origin);});
  const page=await context.newPage();const heading=name=>page.getByRole('heading',{name,exact:true});const button=name=>page.getByRole('button',{name,exact:true});
  const link=(token,type)=>{const u=new URL('/auth/v1/verify',url);u.search=new URLSearchParams({token,type,redirect_to:CALLBACK});return u.href;};
  const save=async password=>{await page.getByLabel('New password',{exact:true}).fill(password);await page.getByLabel('Confirm password',{exact:true}).fill(password);await button('Save password').click();await heading('Password saved').waitFor();await button('Go to sign in').click();await heading('Sign in to TaskFlow').waitFor();};
  const verify=async password=>{const c=sdk(publicKey);assert.equal(ok(await c.auth.signInWithPassword({email,password})).user.id,id);ok(await c.auth.signOut({scope:'local'}));};
  phase='trusted invitation and browser password setup';assert.equal(recipientMessages(await getMail(mailSearchPath(mailbox)),mailbox).length,0);
  id=ok(await admin.auth.admin.inviteUserByEmail(email,{redirectTo:CALLBACK})).user.id;
  const invite=link(await capture(mailbox,seen,'invite'),'invite');await page.goto(invite);await heading('Set your password').waitFor();assert.equal(page.url(),CALLBACK);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.equal(await heading('All projects').count(),0);
  await page.getByLabel('New password',{exact:true}).fill(original);await page.getByLabel('Confirm password',{exact:true}).fill(replacement);await button('Save password').click();await page.getByText('Passwords do not match.',{exact:true}).waitFor();await save(original);await verify(original);pass('real invite link, clean callback URL, password confirmation, mobile layout and sign-in');
  phase='used invitation link: provider redirect and rejection screen';await page.goto(invite);await heading('Link unavailable').waitFor();
  phase='used invitation link: callback scrub';assert.equal(page.url(),CALLBACK);
  // A fragment-only navigation on the same document does not initialize the app again.
  // Navigate away first so the malformed callback is tested in a fresh document.
  phase='malformed callback: fresh document';await button('Back to sign in').click();await heading('Sign in to TaskFlow').waitFor();
  await page.goto(CALLBACK+'#type=recovery&access_token=invalid&refresh_token=invalid');await heading('Link unavailable').waitFor();
  phase='malformed callback: callback scrub';assert.equal(page.url(),CALLBACK);pass('used invitation and malformed callback denied');
  phase='browser recovery request and password rotation';await button('Back to sign in').click();await button('Forgot password?').click();await heading('Reset your password').waitFor();await page.getByLabel('Email',{exact:true}).fill(email);await button('Send recovery link').click();await page.getByRole('status').waitFor();
  const recovery=link(await capture(mailbox,seen,'recovery'),'recovery');await page.goto(recovery);await heading('Choose a new password').waitFor();assert.equal(page.url(),CALLBACK);await save(replacement);
  assert.ok((await sdk(publicKey).auth.signInWithPassword({email,password:original})).error);await verify(replacement);pass('browser recovery request, captured link, password rotation and old password rejection');
  phase='recovery replay and exact cleanup';await page.goto(recovery);await heading('Link unavailable').waitFor();assert.equal(page.url(),CALLBACK);
  assert.deepEqual(foreign,[]);ok(await admin.auth.admin.deleteUser(id));pass('used recovery link denied, no foreign requests and exact fictional account removed');passed=true;
 }finally{await browser?.close();if(server)await new Promise(r=>server.close(r));if(!passed&&id)console.error('Disposable synthetic account/mail may remain; never reset hosted data.');}
 console.log('REAL LOCAL AUTH BROWSER GATE PASSED. Timed server-side link expiry, privacy and hosted gates remain separate.');
}
main().catch(()=>{console.error('REAL LOCAL AUTH BROWSER GATE NOT PASSED: '+phase+'.');process.exitCode=1;});

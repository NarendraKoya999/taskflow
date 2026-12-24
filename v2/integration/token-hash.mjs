// Actual GoTrue + Mailpit integration for the same synthetic lifecycle used by the staging fixture.
// No hosted calls, real mail, config changes or temporary TTL changes.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {validateRun,localFetch} from './guard.mjs';
import {verifyMailDocker,CALLBACK,mailSearchPath,recipientMessages} from './mail-guard.mjs';
import {capture,getMail} from './mail-capture.mjs';
import {createTokenHashLifecycle} from '../auth/token-hash-lifecycle.mjs';
import {consumeFixtureCallback,CALLBACK as FIXTURE_CALLBACK} from '../staging/email.mjs';

let phase='disposable local preflight';
const ok=r=>{if(r.error)throw Error('Local Auth operation failed');return r.data;};
const pass=s=>console.log('PASS '+s);
const pw=()=>randomBytes(24).toString('base64url')+'aA1!';
function proof(type,token){
 const history={replaceState:(state,title,path)=>assert.equal(path,'/auth/callback')};
 // Reconstruct the proposed fragment locally from the already captured default GoTrue email.
 // This exercises the real parser without configuring or sending a hosted template.
 return consumeFixtureCallback({href:FIXTURE_CALLBACK+'#type='+type+'&token_hash='+encodeURIComponent(token)},history);
}
async function main(){
 const {url,publicKey,adminKey}=validateRun(process.env,process.argv.slice(2));
 verifyMailDocker();
 const sdk=key=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:'implicit'},global:{fetch:localFetch()}});
 const make=()=>{const client=sdk(publicKey);return {client,lifecycle:createTokenHashLifecycle(client,CALLBACK)};};
 const admin=sdk(adminKey),mailbox='taskflow-mail-'+randomUUID(),email=mailbox+'@example.invalid';
 const seen=new Set(),original=pw(),replacement=pw();
 let id,passed=false;
 async function rejected(type,token){
  const {client,lifecycle}=make();
  // Capture only the server's safe error code (never the proof, JWT, or response body).
  const verify=client.auth.verifyOtp.bind(client.auth);let serverError;
  client.auth.verifyOtp=async args=>{const result=await verify(args);serverError=result.error?.code;return result;};
  await assert.rejects(lifecycle.accept(proof(type,token)));
  assert.equal(serverError,'otp_expired');
  assert.equal(ok(await client.auth.getSession()).session,null);
  await assert.rejects(lifecycle.finish(pw()));
 }
 async function assertRefreshRevoked(token){
  const result=await sdk(publicKey).auth.refreshSession({refresh_token:token});
  assert.ok(result.error&&[400,401,403].includes(result.error.status)&&!result.data?.session);
 }
 try{
  phase='verify empty synthetic mailbox';
  assert.equal(recipientMessages(await getMail(mailSearchPath(mailbox)),mailbox).length,0);
  phase='trusted operator invitation';
  id=ok(await admin.auth.admin.inviteUserByEmail(email,{redirectTo:CALLBACK})).user.id;
  phase='capture exact invitation from local mail';
  const invite=await capture(mailbox,seen,'invite');
  phase='validate captured invitation SHA-224 format';
  assert.match(invite,/^[a-f0-9]{56}$/);
  pass('real captured invite hash matches strict fixture format');
  phase='invite hash presented as recovery';
  await rejected('recovery',invite);
  pass('wrong recovery purpose for unused invitation denied');
  phase='correct invitation through shared lifecycle';
  const invited=make();await invited.lifecycle.accept(proof('invite',invite));
  assert.equal(ok(await invited.client.auth.getUser()).user.id,id);
  const inviteRefresh=ok(await invited.client.auth.getSession()).session.refresh_token;
  await invited.lifecycle.finish(original);
  assert.equal(ok(await invited.client.auth.getSession()).session,null);
  await assertRefreshRevoked(inviteRefresh);
  await rejected('invite',invite);
  await assert.rejects(invited.lifecycle.finish(pw()));
  pass('shared lifecycle sets invitation password, clears session, revokes refresh and rejects replay');
  phase='confirmed sign-in and recovery capture';
  const signed=sdk(publicKey);assert.equal(ok(await signed.auth.signInWithPassword({email,password:original})).user.id,id);
  ok(await signed.auth.signOut({scope:'local'}));
  const recover=make();
  await assert.rejects(recover.lifecycle.request('real@example.com'));
  await recover.lifecycle.request(email);
  phase='capture exact recovery from local mail';
  const token=await capture(mailbox,seen,'recovery');
  phase='validate captured recovery SHA-224 format';assert.match(token,/^[a-f0-9]{56}$/);assert.notEqual(token,invite);
  pass('shared lifecycle requests fictional recovery and captures real hash');
  phase='wrong invitation purpose and random recovery hash';
  await rejected('invite',token);
  await rejected('recovery',randomBytes(28).toString('hex'));
  pass('wrong invitation purpose and invalid recovery hash denied');
  phase='correct recovery and global session revocation';
  await recover.lifecycle.accept(proof('recovery',token));
  assert.equal(ok(await recover.client.auth.getUser()).user.id,id);
  const recRefresh=ok(await recover.client.auth.getSession()).session.refresh_token;
  await recover.lifecycle.finish(replacement);
  assert.equal(ok(await recover.client.auth.getSession()).session,null);
  await assertRefreshRevoked(recRefresh);
  await rejected('recovery',token);
  const old=await sdk(publicKey).auth.signInWithPassword({email,password:original});assert.ok(old.error);
  const fresh=sdk(publicKey);assert.equal(ok(await fresh.auth.signInWithPassword({email,password:replacement})).user.id,id);
  ok(await fresh.auth.signOut({scope:'global'}));
  pass('password rotation, old credentials, revoked refresh and replay checked');
  phase='exact fictional account cleanup';
  const found=ok(await admin.auth.admin.getUserById(id)).user;
  assert.equal(found.email,email);ok(await admin.auth.admin.deleteUser(id));id=null;
  pass('exact fictional Auth account removed; local mail only');
  passed=true;
 }finally{
  if(!passed&&id){
   try{const found=ok(await admin.auth.admin.getUserById(id)).user;if(found?.id===id&&found.email===email){ok(await admin.auth.admin.deleteUser(id));id=null;}}catch{}
   if(id)console.error('Synthetic local account cleanup unconfirmed; inspect only the disposable stack.');
  }
 }
 console.log('REAL LOCAL TOKEN-HASH LIFECYCLE GATE PASSED. Hosted templates, actual mail delivery and staging browser verification remain separate.');
}
main().catch(()=>{console.error('REAL LOCAL TOKEN-HASH LIFECYCLE GATE NOT PASSED: '+phase+'.');process.exitCode=1;});

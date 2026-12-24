// Real disposable Auth + captured mail acceptance. No browser callback, hosted calls or external recipients.
import assert from 'node:assert/strict';
import {randomUUID, randomBytes} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {validateRun,localFetch} from './guard.mjs';
import {verifyMailDocker,CALLBACK,mailSearchPath,recipientMessages} from './mail-guard.mjs';
import {getMail,capture} from './mail-capture.mjs';
let phase='local mail preflight';
const ok=r=>{if(r.error)throw Error('Local Auth operation failed');return r.data;};
const pass=s=>console.log(`PASS ${s}`);
const pw=()=>randomBytes(24).toString('base64url')+'aA1!';
async function main(){
 const {url,publicKey,adminKey}=validateRun(process.env,process.argv.slice(2));verifyMailDocker();
 const sdk=key=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:'implicit'},global:{fetch:localFetch()}});
 const admin=sdk(adminKey);const mailbox='taskflow-mail-'+randomUUID(), email=mailbox+'@example.invalid';const original=pw(), replacement=pw();const seen=new Set();let id,passed=false;
 try{
  phase='local mailbox availability';assert.equal(recipientMessages(await getMail(mailSearchPath(mailbox)),mailbox).length,0);
  phase='trusted operator invite and local capture';const invited=ok(await admin.auth.admin.inviteUserByEmail(email,{redirectTo:CALLBACK}));id=invited.user?.id;assert.ok(id);const inviteToken=await capture(mailbox,seen,'invite');pass('trusted invite email captured in local mailbox');
  phase='invite token verification and password setup';const inviteClient=sdk(publicKey);const invite=ok(await inviteClient.auth.verifyOtp({token_hash:inviteToken,type:'invite'}));assert.equal(invite.user?.id,id);assert.ok(invite.session?.access_token);assert.equal(ok(await inviteClient.auth.getUser()).user?.id,id);ok(await inviteClient.auth.updateUser({password:original}));ok(await inviteClient.auth.signOut({scope:'local'}));
  const replayInvite=sdk(publicKey);assert.ok((await replayInvite.auth.verifyOtp({token_hash:inviteToken,type:'invite'})).error);const signIn=sdk(publicKey);assert.equal(ok(await signIn.auth.signInWithPassword({email,password:original})).user?.id,id);ok(await signIn.auth.signOut({scope:'local'}));pass('invite verified, password set, sign-in works and invite replay denied');
  phase='password recovery email capture';const recoveryRequest=sdk(publicKey);ok(await recoveryRequest.auth.resetPasswordForEmail(email,{redirectTo:CALLBACK}));const recoveryToken=await capture(mailbox,seen,'recovery');pass('recovery email captured in local mailbox');
  phase='invalid and single-use recovery token checks';const bad=sdk(publicKey);assert.ok((await bad.auth.verifyOtp({token_hash:randomBytes(32).toString('hex'),type:'recovery'})).error);const recover=sdk(publicKey);const verified=ok(await recover.auth.verifyOtp({token_hash:recoveryToken,type:'recovery'}));assert.equal(verified.user?.id,id);assert.ok(verified.session?.access_token);assert.equal(ok(await recover.auth.getUser()).user?.id,id);ok(await recover.auth.updateUser({password:replacement}));ok(await recover.auth.signOut({scope:'global'}));assert.ok((await sdk(publicKey).auth.verifyOtp({token_hash:recoveryToken,type:'recovery'})).error);pass('invalid/replayed recovery tokens rejected and password changed');
  phase='credential rotation and cleanup';const previous=sdk(publicKey);assert.ok((await previous.auth.signInWithPassword({email,password:original})).error);const next=sdk(publicKey);assert.equal(ok(await next.auth.signInWithPassword({email,password:replacement})).user?.id,id);ok(await next.auth.signOut({scope:'global'}));ok(await admin.auth.admin.deleteUser(id));pass('old password rejected, new password works and exact fictional account removed');passed=true;
 }finally{if(!passed&&id)console.error('Disposable synthetic account/mail may remain; do not reset or alter hosted data.');}
 console.log('REAL LOCAL AUTH EMAIL GATE PASSED. Browser invitation/recovery screens, timed expiry and hosted gates remain separate.');
}
main().catch(()=>{console.error(`REAL LOCAL AUTH EMAIL GATE NOT PASSED: ${phase}.`);process.exitCode=1;});

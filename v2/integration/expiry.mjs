// Wall-clock expiry gate; only fresh fictional accounts in the disposable local stack.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {validateRun,localFetch} from './guard.mjs';
import {CALLBACK,mailSearchPath,recipientMessages} from './mail-guard.mjs';
import {capture,getMail} from './mail-capture.mjs';
import {verifyExpiryDocker,jwtExpiry,OTP_SECONDS} from './expiry-guard.mjs';
let phase='local expiry preflight';
const ok=r=>{if(r.error)throw Error('Local API operation failed');return r.data;};
const pass=s=>console.log('PASS '+s);
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const pw=()=>randomBytes(24).toString('base64url')+'aA1!';
const mailbox=()=> 'taskflow-mail-'+randomUUID();
async function waitUntil(at,label){const seconds=Math.max(0,Math.ceil((at-Date.now())/1000));if(seconds>300)throw Error('Unexpected expiry wait');if(seconds)console.log('Waiting '+seconds+' seconds for '+label+' (real wall-clock time)');while(Date.now()<at)await pause(Math.min(1000,at-Date.now()));}
async function main(){
 const {url,publicKey,adminKey}=validateRun(process.env,process.argv.slice(2));verifyExpiryDocker();
 const net=localFetch();const sdk=key=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:'implicit'},global:{fetch:net}});
 const admin=sdk(adminKey),inv=mailbox(),rec=mailbox(),invEmail=inv+'@example.invalid',recEmail=rec+'@example.invalid',original=pw(),replacement=pw(),taskId=randomUUID(),seen=new Set();
 let inviteId,recId,createdTask=false,passed=false;
 try{
  phase='create fresh invite and confirmed recovery test identity';for(const m of [inv,rec])assert.equal(recipientMessages(await getMail(mailSearchPath(m)),m).length,0);
  inviteId=ok(await admin.auth.admin.inviteUserByEmail(invEmail,{redirectTo:CALLBACK})).user.id;
  recId=ok(await admin.auth.admin.createUser({email:recEmail,password:original,email_confirm:true})).user.id;assert.notEqual(recId,inviteId);
  const inviteToken=await capture(inv,seen,'invite');
  const c=sdk(publicKey);const signed=ok(await c.auth.signInWithPassword({email:recEmail,password:original}));assert.equal(signed.user.id,recId);const jwt=signed.session.access_token,refresh=signed.session.refresh_token,expiresAt=jwtExpiry(signed.session);
  ok(await c.from('tasks').insert({id:taskId,title:'Synthetic expiry task'}).select('id'));createdTask=true;
  const read=()=>net(url+'/rest/v1/tasks?select=id&id=eq.'+taskId,{headers:{apikey:publicKey,Authorization:'Bearer '+jwt}});
  const before=await read();assert.equal(before.status,200);assert.deepEqual(await before.json(),[{id:taskId}]);pass('valid issued access token reads exact private synthetic task');
  phase='recovery email capture and true expiry wait';ok(await sdk(publicKey).auth.resetPasswordForEmail(recEmail,{redirectTo:CALLBACK}));
  const recoveryToken=await capture(rec,seen,'recovery');const otpDeadline=Date.now()+(OTP_SECONDS+5)*1000;
  phase='revoke synthetic session and deny refresh';ok(await c.auth.signOut({scope:'global'}));const refreshAttempt=await sdk(publicKey).auth.refreshSession({refresh_token:refresh});assert.ok(refreshAttempt.error&&[400,401,403].includes(refreshAttempt.error.status));pass('global sign-out prevents revoked refresh token renewal');
  phase='wait for actual invitation and recovery token expiry';await waitUntil(otpDeadline,'local invitation/recovery expiry');
  for(const [token,type] of [[inviteToken,'invite'],[recoveryToken,'recovery']]){const result=await sdk(publicKey).auth.verifyOtp({token_hash:token,type});assert.ok(result.error?.code==='otp_expired'&& !result.data?.session);pass('unused '+type+' token rejected with server otp_expired');}
  phase='fresh recovery link and credential rotation';ok(await sdk(publicKey).auth.resetPasswordForEmail(recEmail,{redirectTo:CALLBACK}));const fresh=await capture(rec,seen,'recovery');assert.notEqual(fresh,recoveryToken);
  const reset=sdk(publicKey);const verified=ok(await reset.auth.verifyOtp({token_hash:fresh,type:'recovery'}));assert.equal(verified.user.id,recId);ok(await reset.auth.updateUser({password:replacement}));ok(await reset.auth.signOut({scope:'global'}));assert.ok((await sdk(publicKey).auth.signInWithPassword({email:recEmail,password:original})).error);pass('fresh recovery link succeeds after expired link and rotates credentials');
  phase='expired access token denied by REST';await waitUntil(expiresAt+5000,'issued access token expiry');const deadline=expiresAt+90000;let rejected=false;
  do{const r=await read();if(r.status===401){rejected=true;break;}assert.equal(r.status,200);await pause(2000);}while(Date.now()<deadline);
  assert.ok(rejected);pass('original access token rejected by REST after its real expiry');
  phase='fresh authentication and exact synthetic cleanup';const freshClient=sdk(publicKey);assert.equal(ok(await freshClient.auth.signInWithPassword({email:recEmail,password:replacement})).user.id,recId);
  assert.deepEqual(ok(await freshClient.from('tasks').select('id').eq('id',taskId)),[{id:taskId}]);assert.deepEqual(ok(await freshClient.from('tasks').delete().eq('id',taskId).select('id')),[{id:taskId}]);createdTask=false;
  ok(await freshClient.auth.signOut({scope:'global'}));ok(await admin.auth.admin.deleteUser(inviteId));inviteId=null;ok(await admin.auth.admin.deleteUser(recId));recId=null;passed=true;pass('fresh sign-in restores access and exact fictional records removed');
 }finally{if(!passed&&(inviteId||recId||createdTask))console.error('Disposable synthetic account/task/mail may remain. Never reset or alter hosted data.');}
 console.log('REAL LOCAL AUTH EXPIRY GATE PASSED. Browser idle-session UX, privacy, hosted and production TTL policy remain separate.');
}
main().catch(()=>{console.error('REAL LOCAL AUTH EXPIRY GATE NOT PASSED: '+phase+'.');process.exitCode=1;});

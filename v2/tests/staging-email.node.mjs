import test from 'node:test';
import assert from 'node:assert/strict';
import {FIXTURE} from '../staging/config.mjs';
import {CALLBACK,consumeFixtureCallback,createFixtureEmailService,reloadFixtureCallbackOnHashChange} from '../staging/email.mjs';
const token_hash='a'.repeat(56),invite={type:'invite',token_hash},recovery={type:'recovery',token_hash};
const user={id:'fictional-a',email:'a@example.invalid',email_confirmed_at:'2026-12-23'};
function mock({ident=user,verified=user,update=user,verifyError=false,cleanupError=false}={}){
 const calls=[],used=new Set();
 const auth={
  async resetPasswordForEmail(email,options){calls.push(['recover',email,options]);return {error:null};},
  async verifyOtp(proof){calls.push(['verify',proof]);if(verifyError||used.has(proof.token_hash))return {error:Error('expired or used')};used.add(proof.token_hash);return {data:{user:verified,session:{user:verified}}};},
  async getUser(){calls.push(['user']);return {data:{user:ident}};},
  async updateUser(args){calls.push(['update',args]);return {data:{user:update}};},
  async signOut(args){calls.push(['logout',args]);return {error:cleanupError?Error('unconfirmed'):null};}
 };
 const make=()=>createFixtureEmailService((url,key,options)=>{assert.equal(url,FIXTURE.apiOrigin);assert.equal(key,FIXTURE.publicKey);assert.equal(options.auth.persistSession,false);assert.equal(options.auth.detectSessionInUrl,false);assert.equal(options.auth.autoRefreshToken,false);return {auth};},{config:FIXTURE,observedOrigin:FIXTURE.siteOrigin,fetchImpl:()=>{throw Error('Unexpected network');}});
 return {make,calls};
}
test('fixture callback scrubs token before verification; rejects query, duplicate, unknown, access JWT, malformed and wrong type',()=>{
 const reads=[];const history={replaceState:(...a)=>reads.push(a)};
 assert.deepEqual(consumeFixtureCallback({href:CALLBACK+'#type=invite&token_hash='+token_hash},history),invite);
 assert.deepEqual(reads[0],[null,'','/auth/callback']);
 for(const suffix of ['#type=invite&token_hash='+'a'.repeat(64),'#type=invite&token_hash=pkce_'+token_hash,'#type=invite&token_hash='+'A'.repeat(56),'?token_hash='+token_hash,'#type=invite&type=recovery&token_hash='+token_hash,'#type=invite&token_hash='+token_hash+'&next=x','#type=invite&access_token=x&refresh_token=y','#type=signup&token_hash='+token_hash,'#type=recovery&token_hash=short',''])assert.throws(()=>consumeFixtureCallback({href:CALLBACK+suffix},history));
 assert.throws(()=>consumeFixtureCallback({href:'https://wrong.invalid/auth/callback#type=invite&token_hash='+token_hash},history));
});
test('only fictional recovery addresses and exact callback; malformed proofs never reach SDK',async()=>{
 const {make,calls}=mock(),s=make();
 await assert.rejects(s.request('real@example.com'));await assert.rejects(s.accept({...invite,access_token:'x'}));await assert.rejects(s.finish('long-fictional-password'));assert.equal(calls.length,0);
 await s.request('a@example.invalid');assert.deepEqual(calls,[['recover','a@example.invalid',{redirectTo:CALLBACK}]]);
});
test('invite and recovery verified by SDK; exact owner, one password mutation and global cleanup',async()=>{
 for(const proof of [invite,recovery]){
  const {make,calls}=mock(),s=make();await s.accept(proof);
  await assert.rejects(s.finish('short'));await s.finish('long-fictional-password');await assert.rejects(s.finish('long-fictional-password'));
  assert.deepEqual(calls.filter(c=>c[0]==='verify'),[['verify',proof]]);
  assert.equal(calls.filter(c=>c[0]==='update').length,1);assert.deepEqual(calls.at(-1),['logout',{scope:'global'}]);
  const replay=make();await assert.rejects(replay.accept(proof));await assert.rejects(replay.finish('long-fictional-password'));
 }
});
test('server denial, nonfictional, unconfirmed or mismatched identity fail closed',async()=>{
 for(const options of [{verifyError:true},{ident:{...user,id:'other'}},{ident:{...user,email:'real@example.com'}},{ident:{...user,email_confirmed_at:null}}]){
  const {make,calls}=mock(options),s=make();await assert.rejects(s.accept(invite));await assert.rejects(s.finish('long-fictional-password'));assert.equal(calls.filter(c=>c[0]==='update').length,0);assert.deepEqual(calls.at(-1),['logout',{scope:'local'}]);
 }
});
test('uncertain mutation or cleanup blocks repeat; cancellation invalidates proof session',async()=>{
 for(const options of [{update:{...user,id:'other'}},{cleanupError:true}]){
  const {make,calls}=mock(options),s=make();await s.accept(invite);await assert.rejects(s.finish('long-fictional-password'));await assert.rejects(s.finish('long-fictional-password'));assert.equal(calls.filter(c=>c[0]==='update').length,1);
 }
 const {make}=mock(),s=make();await s.accept(invite);await s.cancel();await assert.rejects(s.finish('long-fictional-password'));
});

test('same-document callback hash changes re-enter fresh startup only on reserved origin and exact route',()=>{
 let reloaded=0;
 const location=(origin,pathname,hash)=>({origin,pathname,hash,reload:()=>{reloaded++;}});
 for(const [origin,path,hash] of [[FIXTURE.siteOrigin,'/','#workspace-content'],[FIXTURE.siteOrigin,'/auth/recover','#type=invite'],['https://wrong.invalid','/auth/callback','#type=invite'],[FIXTURE.siteOrigin,'/auth/callback','']])assert.equal(reloadFixtureCallbackOnHashChange(location(origin,path,hash)),false);
 assert.equal(reloaded,0);
 assert.equal(reloadFixtureCallbackOnHashChange(location(FIXTURE.siteOrigin,'/auth/callback','#type=invite&token_hash='+token_hash)),true);
 assert.equal(reloaded,1);
});

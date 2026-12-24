import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDeletionLedger} from '../privacy/deletion-ledger.mjs';
import {createDeletionHandler} from '../ui/delete-account.mjs';
const A=randomUUID(),B=randomUUID();
const body={confirmation:'DELETE',password:'fictional'};
async function fixture(fn,options={}){
 const dir=await mkdtemp(join(tmpdir(),'tf-ledger-endpoint-'));
 const config={journal:join(dir,'journal.jsonl'),witness:join(dir,'witness.jsonl'),key:randomBytes(32),ledgerId:randomUUID()};
 try{
  const ledger=createDeletionLedger(config),initial=await ledger.initialize(),calls=[],user={id:A,email:'taskflow-delete-'+randomUUID()+'-a@example.invalid',email_confirmed_at:'yes'};
  let gone=false;
  const sdk=(_url,key)=>key==='admin'?{
   auth:{admin:{async deleteUser(id,soft){calls.push('delete');assert.equal(id,A);assert.equal(soft,false);assert.equal((await ledger.checkpoint()).seq,1);if(options.deleteFailure)return {error:true};gone=true;return {data:{user}};},
    async getUserById(id){calls.push('read-auth');assert.equal(id,A);if(options.authReadFailure)return {error:{status:503}};return gone?{error:{status:404,code:'user_not_found'},data:{user:null}}:{data:{user}};}}},
   from(table){calls.push('read-'+table);return {select:()=>({eq:(_column,id)=>{assert.equal(id,A);return {limit:async()=>options.rowRemaining?{data:[{id:B}]}:{data:gone?[]:[{id:A}]}};}})};}
  }:{auth:{
   getUser:async()=>({data:{user}}),
   signInWithPassword:async args=>args.password!==body.password?{error:true}:{data:{user,session:{}}},
   signOut:async({scope})=>{calls.push(scope==='global'?'revoke':'cleanup-local');return options.revokeFailure&&scope==='global'?{error:true}:{};}
  }};
  const backing=options.intentFailure?{beginStrict:async()=>{throw Error('unavailable');},completeStrict:ledger.completeStrict}:options.completionFailure?{beginStrict:ledger.beginStrict,completeStrict:async()=>{throw Error('unavailable');}}:ledger;
  const handler=createDeletionHandler({url:'local',publicKey:'public',adminKey:'admin'},sdk,{ledger:backing,checkpoint:initial});
  await fn({handler,ledger,initial,calls,gone:()=>gone,config});
 }finally{await rm(dir,{recursive:true,force:true});}
}
test('ledger-enabled endpoint persists intent before delete, proves absence and only then returns success',()=>fixture(async({handler,ledger,initial,calls,config})=>{
 assert.equal(await handler({token:'synthetic',body:{...body,ownerId:B}}),400);
 assert.equal(await handler({token:'synthetic',body:{...body,password:'wrong'}}),401);
 assert.deepEqual(await ledger.checkpoint(),initial);assert.deepEqual(calls,[]);
 assert.equal(await handler({token:'synthetic',body}),204);
 assert.deepEqual(calls,['revoke','delete','read-auth','read-tasks','read-projects']);
 const head=await ledger.checkpoint();assert.equal(head.seq,2);
 assert.deepEqual(await ledger.restorePlan({expected:head,owners:[A,B]}),[A]);
 assert.ok(!(await readFile(config.journal,'utf8')).includes(A));
}));
test('intent write failure prevents deletion and blocks further mutations',()=>fixture(async({handler,ledger,initial,calls,gone})=>{
 assert.equal(await handler({token:'synthetic',body}),503);
 assert.equal(await handler({token:'synthetic',body}),503);
 assert.deepEqual(await ledger.checkpoint(),initial);assert.equal(gone(),false);assert.deepEqual(calls,['cleanup-local']);
},{intentFailure:true}));
test('revocation, deletion, readback or completion uncertainty never reports success; pending intent blocks restore',async()=>{
 for(const options of [{revokeFailure:true},{deleteFailure:true},{authReadFailure:true},{rowRemaining:true},{completionFailure:true}]){
  await fixture(async({handler,ledger,calls})=>{
   assert.equal(await handler({token:'synthetic',body}),503);
   const head=await ledger.checkpoint();assert.equal(head.seq,1);
   await assert.rejects(ledger.restorePlan({expected:head,owners:[A,B]}));
   const before=calls.length;assert.equal(await handler({token:'synthetic',body}),503);assert.equal(calls.length,before);
  },options);
 }
});
test('strict conditional transitions refuse stale heads, completed identity reuse and unresolved prior intent',()=>fixture(async({ledger,initial})=>{
 const head=await ledger.beginStrict(A,initial);
 await assert.rejects(ledger.beginStrict(B,initial));
 await assert.rejects(ledger.beginStrict(B,head));
 await assert.rejects(ledger.beginStrict(A,head));
 await assert.rejects(ledger.completeStrict(A,initial));
 const done=await ledger.completeStrict(A,head);
 await assert.rejects(ledger.beginStrict(A,done));
 assert.equal((await ledger.beginStrict(B,done)).seq,3);
}));

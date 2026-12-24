import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes,randomUUID} from 'node:crypto';
import {createDeletionLedger} from '../privacy/deletion-ledger.mjs';
const A=randomUUID(),B=randomUUID();
async function fixture(fn){
 const dir=await mkdtemp(join(tmpdir(),'tf-deletion-ledger-test-'));
 const config={journal:join(dir,'journal.jsonl'),witness:join(dir,'witness.jsonl'),ledgerId:randomUUID(),key:randomBytes(32)};
 const reopen=()=>createDeletionLedger(config);
 try{const ledger=reopen();const genesis=await ledger.initialize();await fn({config,reopen,ledger,genesis});}finally{await rm(dir,{recursive:true,force:true});}
}
test('intent persists across reopened service and blocks restore; completion is idempotent and minimal',()=>fixture(async({config,reopen,ledger,genesis})=>{
 const outstanding=await ledger.intent(A);assert.equal(outstanding.seq,1);
 const restarted=reopen();assert.deepEqual(await restarted.checkpoint(),outstanding);
 await assert.rejects(restarted.restorePlan({expected:outstanding,owners:[A,B]}));
 assert.deepEqual(await restarted.intent(A),outstanding);
 const complete=await restarted.complete(A);assert.equal(complete.seq,2);
 assert.deepEqual(await reopen().restorePlan({expected:complete,owners:[A,B]}),[A]);
 assert.deepEqual(await reopen().complete(A),complete);
 assert.deepEqual(await reopen().restorePlan({expected:complete,owners:[B]}),[]);
 await assert.rejects(reopen().restorePlan({expected:genesis,owners:[A,B]}));
 const raw=await readFile(config.journal,'utf8');assert.ok(!raw.includes(A)&&!raw.includes(B)&&!raw.includes('@'));
}));
test('refuses completion without prior intent, duplicate/invalid inventory, wrong secret and missing witness',()=>fixture(async({config,ledger,reopen,genesis})=>{
 await assert.rejects(ledger.complete(A));
 await assert.rejects(ledger.intent('not-a-uuid'));
 await assert.rejects(ledger.restorePlan({expected:genesis,owners:[A,A]}));
 await assert.rejects(createDeletionLedger({...config,key:randomBytes(32)}).checkpoint());
 await unlink(config.witness);await assert.rejects(reopen().restorePlan({expected:genesis,owners:[A]}));
}));
test('detects tampering, truncation and rollback via independently retained head',()=>fixture(async({config,ledger,reopen})=>{
 const j=await readFile(config.journal),w=await readFile(config.witness);
 await ledger.intent(A);const head=await ledger.complete(A);
 const full=await readFile(config.journal);
 await writeFile(config.journal,full.subarray(0,-4));await assert.rejects(reopen().restorePlan({expected:head,owners:[A,B]}));
 await writeFile(config.journal,full);await writeFile(config.witness,w);await assert.rejects(reopen().restorePlan({expected:head,owners:[A,B]}));
 await writeFile(config.journal,j);await assert.rejects(reopen().restorePlan({expected:head,owners:[A,B]}));
}));
test('exclusive lock blocks concurrent writer; wrong ledger namespace and edited authenticated record denied',()=>fixture(async({config,ledger,reopen})=>{
 const checkpoint=await ledger.checkpoint();await writeFile(config.journal+'.lock','synthetic stale lock',{flag:'wx'});await assert.rejects(ledger.intent(A));await assert.rejects(ledger.restorePlan({expected:checkpoint,owners:[A,B]}));await unlink(config.journal+'.lock');
 await ledger.intent(A);const head=await ledger.complete(A);
 await assert.rejects(createDeletionLedger({...config,ledgerId:randomUUID()}).checkpoint());
 const raw=await readFile(config.journal,'utf8');await writeFile(config.journal,raw.replace('"kind":"intent"','"kind":"complete"'));await assert.rejects(reopen().restorePlan({expected:head,owners:[A,B]}));
}));

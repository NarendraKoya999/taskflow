import test from 'node:test';
import assert from 'node:assert/strict';
import {sha256,verifyArchive,reconcilePlan} from '../integration/backup-restore-core.mjs';
const a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
test('archive checksum and magic bytes required',()=>{
 const synthetic=Buffer.concat([Buffer.from('PGDMP'),Buffer.alloc(150)]);
 const digest=sha256(synthetic);assert.equal(verifyArchive(synthetic,digest),synthetic);
 const corrupted=Buffer.from(synthetic);corrupted[100]=1;
 assert.throws(()=>verifyArchive(corrupted,digest));assert.throws(()=>verifyArchive(Buffer.alloc(150),sha256(Buffer.alloc(150))));
});
test('external deletion receipt replay exact known owner only',()=>{assert.deepEqual(reconcilePlan([{ownerId:a,deletedAt:2}],[a,b],1),[a]);});
test('missing, malformed, duplicate, foreign or stale deletion ledger fails closed',()=>{
 for(const receipts of [null,[],[{ownerId:'fake',deletedAt:2}],[{ownerId:a,deletedAt:0}],[{ownerId:a,deletedAt:2},{ownerId:a,deletedAt:3}]])assert.throws(()=>reconcilePlan(receipts,[a,b],1));
});

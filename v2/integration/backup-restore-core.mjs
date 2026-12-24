// Only synthetic archives and exact deletion receipts from the disposable drill.
import {createHash} from 'node:crypto';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
export function verifyArchive(bytes,digest){
 if(!Buffer.isBuffer(bytes)||bytes.length<100||bytes.subarray(0,5).toString()!=='PGDMP'||sha256(bytes)!==digest)throw Error('Invalid backup or checksum mismatch.');
 return bytes;
}
// A deletion ledger is intentionally kept OUTSIDE the backup. Fail closed on missing,
// duplicated or unexpected receipts. This is a drill model, not production retention.
export function reconcilePlan(receipts,expectedOwners,snapshotAt){
 if(!Array.isArray(receipts)||!Array.isArray(expectedOwners)||!Number.isFinite(snapshotAt))throw Error('Deletion ledger missing.');
 const known=new Set(expectedOwners),seen=new Set();
 if(known.size!==expectedOwners.length||expectedOwners.some(id=>!uuid.test(id)))throw Error('Invalid owner inventory.');
 for(const entry of receipts){
  if(!entry||!known.has(entry.ownerId)||seen.has(entry.ownerId)||!Number.isFinite(entry.deletedAt)||entry.deletedAt<snapshotAt)throw Error('Invalid deletion receipt.');
  seen.add(entry.ownerId);
 }
 if(!seen.size)throw Error('Expected deletion receipt absent.');
 return [...seen];
}

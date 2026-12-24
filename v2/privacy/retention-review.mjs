// Offline synthetic review only. No data mutation, scheduler, storage or provider calls.
// A review candidate is not permission to delete, compact, or rewrite a ledger.
export const RECOVERY_SOURCES=Object.freeze(['provider-backups','point-in-time-recovery','manual-archives','restore-clones','operator-exports','test-copies']);
const DAY=86400000;
const validTime=v=>Number.isSafeInteger(v)&&v>=0;
const validLabel=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(v);
function exact(obj,keys){return obj&&Object.getPrototypeOf(obj)===Object.prototype&&Object.keys(obj).sort().join(',')===keys;}
function fresh(when,now){return validTime(when)&&when<=now&&now-when<=DAY;}
export function reviewRetention(evidence){
 const reasons=new Set();
 const block=reason=>reasons.add(reason);
 const result=()=>Object.freeze({status:reasons.size?'blocked':'review-candidate',reasons:Object.freeze([...reasons]),deletionAuthorized:false});
 if(!exact(evidence,'checkpointVerified,completedAt,currentAbsenceVerified,hold,inventory,inventoryComplete,now,policyApproved,reviewNotBefore,unresolvedIntent')){block('invalid-evidence');return result();}
 const {now,completedAt,reviewNotBefore,inventory}=evidence;
 if(!validTime(now)||!validTime(completedAt)||!validTime(reviewNotBefore)||completedAt>now||reviewNotBefore<completedAt){block('invalid-time');return result();}
 if(evidence.policyApproved!==true)block('policy-not-approved');
 if(evidence.checkpointVerified!==true)block('ledger-checkpoint-unverified');
 if(evidence.currentAbsenceVerified!==true)block('account-absence-unverified');
 if(evidence.unresolvedIntent!==false)block('unresolved-intent');
 if(evidence.hold!==false)block('retention-hold-or-unknown');
 if(evidence.inventoryComplete!==true)block('inventory-incomplete');
 if(now<reviewNotBefore)block('minimum-review-date-not-reached');
 if(!Array.isArray(inventory)){block('inventory-invalid');return result();}
 const seen=new Set(),copyIds=new Set();
 for(const source of inventory){
  if(!exact(source,'copies,kind,state,verifiedAt')||!RECOVERY_SOURCES.includes(source.kind)||seen.has(source.kind)||!fresh(source.verifiedAt,now)){
   block('source-missing-duplicate-stale-or-invalid');continue;
  }
  seen.add(source.kind);
  if(!Array.isArray(source.copies)||!['verified-none','verified-inventory'].includes(source.state)||(source.state==='verified-none'&&source.copies.length!==0)||(source.state==='verified-inventory'&&source.copies.length===0)){
   block('source-unverified');continue;
  }
  for(const copy of source.copies){
   if(!exact(copy,'earliestRecoverableAt,id,provenanceVerified,state,verifiedAt')||!validLabel(copy.id)||copyIds.has(copy.id)||copy.provenanceVerified!==true||!validTime(copy.earliestRecoverableAt)||copy.earliestRecoverableAt>now||!fresh(copy.verifiedAt,now)||copy.verifiedAt>source.verifiedAt||!['recoverable','verified-destroyed'].includes(copy.state)){
    block('copy-missing-duplicate-stale-or-invalid');continue;
   }
   copyIds.add(copy.id);
   // Equality is conservatively treated as potentially containing the deleted ID.
   if(copy.state==='recoverable'&&copy.earliestRecoverableAt<=completedAt)block('recoverable-pre-deletion-copy');
  }
 }
 if(RECOVERY_SOURCES.some(kind=>!seen.has(kind)))block('required-source-not-verified');
 return result();
}

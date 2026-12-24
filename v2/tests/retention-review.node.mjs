import test from 'node:test';
import assert from 'node:assert/strict';
import {RECOVERY_SOURCES,reviewRetention} from '../privacy/retention-review.mjs';
const DAY=86400000,now=Date.UTC(2026,11,23),completedAt=now-40*DAY;
const base=()=>({now,completedAt,reviewNotBefore:completedAt+30*DAY,checkpointVerified:true,currentAbsenceVerified:true,hold:false,inventoryComplete:true,policyApproved:true,unresolvedIntent:false,inventory:RECOVERY_SOURCES.map(kind=>({kind,state:'verified-none',verifiedAt:now,copies:[]}))});
const copy=(earliestRecoverableAt,state='recoverable',verifiedAt=now,id='fictional-copy')=>({id,earliestRecoverableAt,provenanceVerified:true,state,verifiedAt});
function withCopy(item,index=0){const data=base();data.inventory[index]={...data.inventory[index],state:'verified-inventory',copies:[item]};return data;}
test('all sources verified, no holds and approved review floor produces candidate only, never deletion permission',()=>{
 const result=reviewRetention(base());assert.deepEqual(result,{status:'review-candidate',reasons:[],deletionAuthorized:false});
 assert.equal(reviewRetention({...base(),policyApproved:false}).status,'blocked');
 assert.equal(reviewRetention({...base(),reviewNotBefore:now+DAY}).status,'blocked');
});
test('recoverable pre-deletion backups, equality boundary and PITR history prevent eligibility',()=>{
 for(const point of [completedAt-DAY,completedAt])for(const index of [0,1,2,3,4,5]){
  const result=reviewRetention(withCopy(copy(point),index));assert.equal(result.status,'blocked');assert.ok(result.reasons.includes('recoverable-pre-deletion-copy'));
 }
 assert.equal(reviewRetention(withCopy(copy(completedAt+1))).status,'review-candidate');
 assert.equal(reviewRetention(withCopy(copy(completedAt-DAY,'verified-destroyed'))).status,'review-candidate');
});
test('missing, stale, duplicate, unknown and malformed inventory evidence blocks review',()=>{
 const absent=base();absent.inventory.pop();
 const stale=base();stale.inventory[0].verifiedAt=now-DAY-1;
 const duplicate=base();duplicate.inventory.push(duplicate.inventory[0]);
 const unknown=base();unknown.inventory[0].state='unknown';
 for(const input of [absent,stale,duplicate,unknown,withCopy(copy(completedAt-DAY,'verified-destroyed',now-DAY-1)),withCopy(copy(now+1)),withCopy({...copy(completedAt+1),provenanceVerified:false})])assert.equal(reviewRetention(input).status,'blocked');
});
test('unresolved intent, unverified checkpoint or absence, unknown legal hold and incomplete inventory fail closed',()=>{
 for(const change of [{unresolvedIntent:true},{checkpointVerified:false},{currentAbsenceVerified:false},{hold:true},{hold:null},{inventoryComplete:false},{completedAt:now+1},{reviewNotBefore:0}]){
  const result=reviewRetention({...base(),...change});assert.equal(result.status,'blocked');assert.equal(result.deletionAuthorized,false);
 }
 assert.equal(reviewRetention(null).status,'blocked');
});

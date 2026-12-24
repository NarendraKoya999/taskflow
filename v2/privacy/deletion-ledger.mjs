// Synthetic local design only. No hosted storage adapter or production endpoint.
import {createHmac,timingSafeEqual} from 'node:crypto';
import {open,readFile,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HEX=/^[0-9a-f]{64}$/;
const ZERO='0'.repeat(64);
const fail=()=>{throw Error('Deletion ledger unavailable, inconsistent or incomplete; restoration blocked.');};
const validOwner=id=>typeof id==='string'&&UUID.test(id);
function equal(a,b){return typeof a==='string'&&typeof b==='string'&&HEX.test(a)&&HEX.test(b)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));}
const shape=(o,keys)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).sort().join(',')===keys;
function lines(bytes){
 if(bytes.length>1024*1024||!bytes.endsWith('\n'))fail();
 try{return bytes.slice(0,-1).split('\n').map(x=>JSON.parse(x));}catch{fail();}
}
async function durable(path,flag,value){
 const file=await open(path,flag,0o600);
 try{await file.writeFile(JSON.stringify(value)+'\n','utf8');await file.sync();}finally{await file.close();}
}
export function createDeletionLedger({journal,witness,key,ledgerId}){
 if(!Buffer.isBuffer(key)||key.length!==32||!validOwner(ledgerId)||typeof journal!=='string'||typeof witness!=='string'||resolve(journal)===resolve(witness))fail();
 const secret=Buffer.from(key),lock=journal+'.lock';
 function mac(label,value){return createHmac('sha256',secret).update(JSON.stringify([label,ledgerId,value])).digest('hex');}
 const tag=id=>{if(!validOwner(id))fail();return mac('owner',id);};
 const seal=(seq,head)=>({seq,head,seal:mac('witness',[seq,head])});
 const genesis=seal(0,ZERO);
 async function load(){
  const [raw,anchors]=await Promise.all([readFile(journal,'utf8'),readFile(witness,'utf8')]);
  const rows=lines(raw),heads=lines(anchors);
  if(rows.length!==heads.length||rows.length===0||JSON.stringify(rows[0])!==JSON.stringify(genesis)||JSON.stringify(heads[0])!==JSON.stringify(genesis))fail();
  let checkpoint=genesis;
  const states=new Map();
  for(let i=1;i<rows.length;i++){
   const r=rows[i],h=heads[i];
   if(!shape(r,'at,kind,mac,owner,prev,seq')||r.seq!==i||!Number.isSafeInteger(r.at)||r.at<0||!HEX.test(r.owner)||!equal(r.prev,checkpoint.head)||!['intent','complete'].includes(r.kind))fail();
   if(!equal(r.mac,mac('entry',[r.seq,r.at,r.kind,r.owner,r.prev])))fail();
   const old=states.get(r.owner);
   if((r.kind==='intent'&&old)||(r.kind==='complete'&&old!=='intent'))fail();
   states.set(r.owner,r.kind);
   checkpoint=seal(i,r.mac);
   if(!shape(h,'head,seal,seq')||h.seq!==i||!equal(h.head,checkpoint.head)||!equal(h.seal,checkpoint.seal))fail();
  }
  return {checkpoint,states};
 }
 async function locked(fn){
  const held=await open(lock,'wx',0o600);
  try{return await fn();}finally{await held.close();await unlink(lock);}
 }
 function assertCheckpoint(expected,actual){
  if(!shape(expected,'head,seal,seq')||expected.seq!==actual.seq||!equal(expected.head,actual.head)||!equal(expected.seal,actual.seal))fail();
 }
 async function append(owner,kind,expected,strict=false){
  return locked(async()=>{
   const current=await load(),ownerTag=tag(owner),old=current.states.get(ownerTag);
   if(strict){
    assertCheckpoint(expected,current.checkpoint);
    if(kind==='intent'&&(old||[...current.states.values()].includes('intent')))fail();
    if(kind==='complete'&&old!=='intent')fail();
   }
   // Idempotent retry of the same state; never mint a second intent/receipt.
   if(old===kind||(old==='complete'&&kind==='intent'))return current.checkpoint;
   if((kind==='complete'&&old!=='intent')||(kind==='intent'&&old))fail();
   const seq=current.checkpoint.seq+1,at=Date.now(),prev=current.checkpoint.head;
   const r={seq,at,kind,owner:ownerTag,prev,mac:mac('entry',[seq,at,kind,ownerTag,prev])};
   const next=seal(seq,r.mac);
   // A crash between durable writes leaves inconsistent heads; no automatic repair.
   await durable(journal,'a',r);await durable(witness,'a',next);
   const readback=await load();if(!equal(readback.checkpoint.head,next.head))fail();
   return readback.checkpoint;
  });
 }
 return Object.freeze({
  async initialize(){return locked(async()=>{await durable(journal,'wx',genesis);await durable(witness,'wx',genesis);return (await load()).checkpoint;});},
  intent:owner=>append(owner,'intent'),
  complete:owner=>append(owner,'complete'),
  // Endpoint-only conditional transitions: do not silently authorize a retry
  // or a new intent after an unresolved earlier deletion.
  beginStrict:(owner,expected)=>append(owner,'intent',expected,true),
  completeStrict:(owner,expected)=>append(owner,'complete',expected,true),
  async checkpoint(){return (await load()).checkpoint;},
  async restorePlan({expected,owners}){return locked(async()=>{
   const {checkpoint,states}=await load();
   // expected must come from an independently retained trusted latest checkpoint,
   // not from the restored archive or a newly generated guess.
   assertCheckpoint(expected,checkpoint);
   if(!Array.isArray(owners)||owners.some(id=>!validOwner(id))||new Set(owners).size!==owners.length)fail();
   if([...states.values()].includes('intent'))fail();
   // Replay ALL retained completed deletions against inventory; no clock cutoff.
   return owners.filter(id=>states.get(tag(id))==='complete');
  });}
 });
}

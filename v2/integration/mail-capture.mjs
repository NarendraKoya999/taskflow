import assert from 'node:assert/strict';
import {MAIL_ORIGIN,mailSearchPath,mailMessagePath,exactRecipient,recipientMessages,tokenFromMessage} from './mail-guard.mjs';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
export async function getMail(path){const target=new URL(path,MAIL_ORIGIN);assert.equal(target.origin,MAIL_ORIGIN);const r=await fetch(target,{headers:{accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(5000)});if(r.status===404)return null;if(!r.ok)throw Error('Local mail request failed');return r.json();}
export async function capture(mailbox,seen,type){
 const until=Date.now()+25000;let matched=0;
 while(Date.now()<until){
  const rows=recipientMessages(await getMail(mailSearchPath(mailbox)),mailbox);matched=Math.max(matched,rows.length);
  for(const row of rows){
   if(seen.has(row.ID))continue;
   const message=await getMail(mailMessagePath(row.ID));
   if(!message||message.ID!==row.ID||!exactRecipient(message,mailbox))continue;
   let token;try{token=tokenFromMessage(message,type);}catch{continue;}
   seen.add(row.ID);return token;
  }
  await pause(500);
 }
 console.error('Local Mailpit capture: '+matched+' exact-recipient message(s); no usable '+type+' link.');
 throw Error('Expected local message not captured');
}

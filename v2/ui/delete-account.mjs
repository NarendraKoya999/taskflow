// Only the guarded disposable local server enables this endpoint.
// No caller-selected target ID, no server key in browser output, no logging.
import {createClient} from '@supabase/supabase-js';
import {localFetch,validateRun,verifyDocker} from '../integration/guard.mjs';
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:localFetch()}};
const fictional=/^taskflow-delete-[a-f0-9-]{36}-[ab]@example\.invalid$/;
// Legacy fixture remains for the prior test. Ledger-enabled mode must receive
// the last trusted checkpoint from the local operator's isolated drill.
export function createDeletionHandler({url,publicKey,adminKey},sdk=createClient,{ledger=null,checkpoint=null}={}){
 if(ledger&&(!checkpoint||typeof ledger.beginStrict!=='function'||typeof ledger.completeStrict!=='function'))throw Error('Ledger checkpoint required.');
 const admin=sdk(url,adminKey,opts);
 let pending=false,ledgerBlocked=false,expected=checkpoint;
 return async function remove({token,body}){
  if(typeof token!=='string'||!token||token.length>8192||!body||Object.getPrototypeOf(body)!==Object.prototype||Object.keys(body).sort().join(',')!=='confirmation,password'||body.confirmation!=='DELETE'||typeof body.password!=='string'||!body.password||body.password.length>1024)return 400;
  if(pending)return 429;
  if(ledgerBlocked)return 503;
  pending=true;
  try{
   const identityClient=sdk(url,publicKey,opts);
   let identity;
   try{const result=await identityClient.auth.getUser(token);if(result.error)return 401;identity=result.data?.user;}catch{return 503;}
   if(!identity?.id||!identity.email_confirmed_at||!fictional.test(identity.email||''))return 401;
   const reauth=sdk(url,publicKey,opts);
   let intentStarted=false,temporarySession=false,revoked=false;
   try{
    const verified=await reauth.auth.signInWithPassword({email:identity.email,password:body.password});
    temporarySession=Boolean(verified.data?.session);
    if(verified.error||verified.data?.user?.id!==identity.id||!verified.data.user.email_confirmed_at||!verified.data.session){
     if(temporarySession)try{await reauth.auth.signOut({scope:'local'});}catch{}
     return 401;
    }
    if(ledger){
     // If an append or its readback is uncertain, stop this handler; no delete.
     intentStarted=true;
     expected=await ledger.beginStrict(identity.id,expected);
    }
    // Revoke the newly created verification session and other refresh tokens.
    // Issued JWTs may remain valid until expiry; cascades and RLS protect data.
    const signOut=await reauth.auth.signOut({scope:'global'});
    if(signOut.error)throw Error('Session revocation unconfirmed');
    revoked=true;
    const result=await admin.auth.admin.deleteUser(identity.id,false);
    if(result.error||result.data?.user?.id!==identity.id)throw Error('Deletion unconfirmed');
    if(ledger){
     const absent=await admin.auth.admin.getUserById(identity.id);
     // An arbitrary transport or authorization error is not proof of absence.
     if(absent.error?.status!==404||absent.error?.code!=='user_not_found'||absent.data?.user)throw Error('Auth absence unconfirmed');
     for(const table of ['tasks','projects']){
      const rows=await admin.from(table).select('id').eq('owner_id',identity.id).limit(1);
      if(rows.error||!Array.isArray(rows.data)||rows.data.length!==0)throw Error('Cascade unconfirmed');
     }
     expected=await ledger.completeStrict(identity.id,expected);
    }
    return 204;
   }catch{
    if(intentStarted)ledgerBlocked=true;
    if(temporarySession&&!revoked)try{await reauth.auth.signOut({scope:'local'});}catch{}
    return 503;
   }
  }finally{pending=false;}
 };
}
export function guardedDeletion(env,argv){
 const config=validateRun(env,argv);verifyDocker();return createDeletionHandler(config);
}
export async function readDeletionRequest(req,origin){
 if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return null;
 const auth=req.headers.authorization;
 if(typeof auth!=='string'||!auth.startsWith('Bearer '))return null;
 let length=0;const chunks=[];
 for await(const chunk of req){length+=chunk.length;if(length>8192)throw Error('Invalid request');chunks.push(chunk);}
 return {token:auth.slice(7),body:JSON.parse(Buffer.concat(chunks).toString('utf8'))};
}

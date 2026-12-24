// Shared synthetic-only lifecycle. Callers must establish their own exact network boundary.
const fictional=email=>typeof email==='string'&&email.length<=254&&/^[-a-z0-9._+]+@example\.invalid$/i.test(email.trim());
export function validProof(proof){
 return proof&&Object.keys(proof).sort().join(',')==='token_hash,type'&&['invite','recovery'].includes(proof.type)&&typeof proof.token_hash==='string'&&/^[a-f0-9]{56}$/.test(proof.token_hash);
}
export function createTokenHashLifecycle(client,callback){
 let state='new',owner=null;
 async function confirmed(){
  const {data,error}=await client.auth.getUser();
  const user=data?.user;
  if(error||!user?.id||!user.email_confirmed_at||!fictional(user.email))throw Error('Invalid fixture identity');
  return user.id;
 }
 async function close(scope='local'){
  state='closed';owner=null;
  const {error}=await client.auth.signOut({scope});
  if(error)throw Error('Fixture cleanup unconfirmed');
 }
 return Object.freeze({
  async request(email){
   if(state!=='new'||!fictional(email))throw Error('Use a fictional fixture address');
   const {error}=await client.auth.resetPasswordForEmail(email.trim(),{redirectTo:callback});
   if(error)throw Error('Fixture recovery unavailable');
  },
  async accept(proof){
   if(state!=='new'||!validProof(proof))throw Error('Invalid fixture proof');
   state='verifying';
   try{
    const {data,error}=await client.auth.verifyOtp({type:proof.type,token_hash:proof.token_hash});
    if(error||!data?.session?.user?.id||data.user?.id!==data.session.user.id)throw Error();
    owner=await confirmed();
    if(owner!==data.user.id)throw Error();
    state='verified';
   }catch{try{await close();}catch{}throw Error('Invalid fixture proof');}
  },
  async finish(password){
   if(state!=='verified'||typeof password!=='string'||password.length<12||password.length>128)throw Error('Cannot change fixture password');
   state='saving';
   try{
    if(await confirmed()!==owner)throw Error();
    const {data,error}=await client.auth.updateUser({password});
    if(error||data?.user?.id!==owner)throw Error();
    await close('global');
   }catch{try{await close();}catch{}throw Error('Fixture password or cleanup unconfirmed');}
  },
  async cancel(){if(state==='verifying'||state==='saving')throw Error('Fixture operation pending');await close();}
 });
}

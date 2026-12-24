import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthService, createLocalV2Client, validateLocalConfig, LOCAL_V2_URL } from '../auth/local-client.mjs';
const key = 'sb_publishable_synthetic-test';
const jwt = role => 'e30.' + Buffer.from(JSON.stringify({role})).toString('base64url') + '.fake';
test('restrict configuration to separate loopback endpoint and public keys', () => {
  assert.deepEqual(validateLocalConfig(LOCAL_V2_URL,key), {url:LOCAL_V2_URL,key});
  assert.doesNotThrow(() => validateLocalConfig(LOCAL_V2_URL,jwt('anon')));
  for (const url of ['https://example.supabase.co','http://127.0.0.1:15421','http://localhost:16421',LOCAL_V2_URL+'/']) {
    assert.throws(() => validateLocalConfig(url,key));
  }
  for (const invalid of ['sb_secret_hidden',jwt('service_role'),jwt('authenticated'),'','bad.jwt.value',null]) {
    assert.throws(() => validateLocalConfig(LOCAL_V2_URL,invalid));
  }
});
test('auth configuration does not persist by default or process URL tokens', () => {
  const args = createLocalV2Client((...args)=>args,{url:LOCAL_V2_URL,key});
  assert.equal(args[2].auth.persistSession,false);
  assert.equal(args[2].auth.detectSessionInUrl,false);
  assert.equal(args[2].auth.storageKey,'taskflow-v2-local-auth');
  assert.equal(args[2].auth.flowType,'pkce');
});
test('sign-in verifies confirmed identity via getUser; returns only ID',async ()=>{
  const calls=[];
  const auth=createAuthService({auth:{
    signInWithPassword:async x => {calls.push(x);return {error:null}},
    getUser:async()=>({data:{user:{id:'a',email_confirmed_at:'date',email:'private@example.invalid'}},error:null})
  }});
  assert.deepEqual(await auth.signIn(' test@example.invalid ','synthetic'),{id:'a'});
  assert.equal(calls[0].email,'test@example.invalid');
  assert.equal('signUp' in auth,false);
});
test('rejects unverified or missing identity; closes local session',async ()=>{
  let out=0;
  const auth=createAuthService({auth:{
    signInWithPassword:async()=>({error:null}),
    getUser:async()=>({data:{user:{id:'a'}},error:null}),
    signOut:async x=>{assert.equal(x.scope,'local');out++;return {error:null}}
  }});
  await assert.rejects(auth.signIn('test@example.invalid','synthetic'),/Authentication failed/);
  assert.equal(out,1);
  await assert.rejects(auth.currentUser(),/Authentication failed/);
});
test('generic auth failures and logout failures are surfaced', async()=>{
  const auth=createAuthService({auth:{
    signInWithPassword:async()=>({error:{message:'sensitive detail'}}),
    signOut:async()=>({error:{message:'sensitive detail'}})
  }});
  await assert.rejects(auth.signIn('test@example.invalid','synthetic'),/^Error: Authentication failed/);
  await assert.rejects(auth.signIn('',''),/Authentication failed/);
  await assert.rejects(auth.signOut(),/Sign out failed/);
});

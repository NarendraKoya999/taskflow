import {validateFixture,fixtureApiFetch} from './config.mjs';
import {createAuthService} from '../auth/local-client.mjs';
import {createOwnerScopedWorkspaceService} from '../workspace/scoped-data.mjs';
import {watchWorkspaceSession} from '../auth/session-watch.mjs';
export function createStagingFixtureConnection(createClient,{config,observedOrigin,fetchImpl=globalThis.fetch}){
 const pin=validateFixture(config,observedOrigin);
 const guardedFetch=fixtureApiFetch(config,observedOrigin,fetchImpl);
 const global={fetch:guardedFetch};
 const client=createClient(pin.apiOrigin,pin.publicKey,{global,auth:{storageKey:'taskflow-v2-staging-fixture',persistSession:false,autoRefreshToken:true,detectSessionInUrl:false,flowType:'pkce'}});
 const auth=createAuthService(client);
 return Object.freeze({
  async signIn(email,password){
   // Synthetic only. Real invitation/recovery and account deletion are not enabled.
   if(typeof email!=='string'||!/^[-a-z0-9._+]+@example\.invalid$/i.test(email.trim()))throw Error('Use a fictional fixture account.');
   const {id}=await auth.signIn(email,password);
   return {id,service:createOwnerScopedWorkspaceService(client,id,token=>createClient(pin.apiOrigin,pin.publicKey,{global,accessToken:async()=>token})),onLost(handler){return watchWorkspaceSession(client,id,handler);}};
  },
  signOut:()=>auth.signOut()
 });
}

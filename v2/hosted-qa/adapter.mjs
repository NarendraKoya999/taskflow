import {assertPin,qaFetch,isQAEmail} from './config.mjs';
import {createAuthService} from '../auth/local-client.mjs';
import {createOwnerScopedWorkspaceService} from '../workspace/scoped-data.mjs';
import {watchWorkspaceSession} from '../auth/session-watch.mjs';
export function createHostedQAConnection(createClient,pin,origin,fetchImpl=globalThis.fetch){
 assertPin(pin,origin);
 const global={fetch:qaFetch(pin,origin,fetchImpl)};
 const client=createClient(pin.apiOrigin,pin.publicKey,{global,auth:{storageKey:'taskflow-hosted-fictional-qa',persistSession:false,autoRefreshToken:true,detectSessionInUrl:false,flowType:'pkce'}});
 const auth=createAuthService(client);
 return Object.freeze({
  async signIn(email,password){
   if(!isQAEmail(email))throw Error('Use an approved fictional QA account.');
   const {id}=await auth.signIn(email,password);
   return {id,service:createOwnerScopedWorkspaceService(client,id,token=>createClient(pin.apiOrigin,pin.publicKey,{global,accessToken:async()=>token})),onLost(handler){return watchWorkspaceSession(client,id,handler);}};
  },
  signOut:()=>auth.signOut()
 });
}

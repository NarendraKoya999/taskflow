import {FIXTURE,validateFixture,fixtureApiFetch,assertFixtureOrigin} from './config.mjs';
import {validProof,createTokenHashLifecycle} from '../auth/token-hash-lifecycle.mjs';
export const CALLBACK=FIXTURE.siteOrigin+'/auth/callback';
// A second email link may only change the fragment of an already-open callback
// document. Re-enter the normal startup/consume path in a new document, not the
// old page's verified state. replaceState scrubbing does not fire hashchange.
export function reloadFixtureCallbackOnHashChange(location){
 if(location.origin===FIXTURE.siteOrigin&&location.pathname==='/auth/callback'&&location.hash){
  location.reload();
  return true;
 }
 return false;
}
export function consumeFixtureCallback(location,history){
 const url=new URL(location.href);
 assertFixtureOrigin(url.origin);
 if(url.pathname!=='/auth/callback')throw Error('Invalid fixture callback');
 history.replaceState(null,'','/auth/callback');
 const params=new URLSearchParams(url.hash.slice(1));
 if(url.search||[...params].length!==2||params.getAll('type').length!==1||params.getAll('token_hash').length!==1)throw Error('Invalid fixture callback');
 const proof={type:params.get('type'),token_hash:params.get('token_hash')};
 if(!validProof(proof))throw Error('Invalid fixture callback');
 return proof;
}
export function createFixtureEmailService(createClient,{config,observedOrigin,fetchImpl=globalThis.fetch}){
 const pin=validateFixture(config,observedOrigin);
 const client=createClient(pin.apiOrigin,pin.publicKey,{global:{fetch:fixtureApiFetch(config,observedOrigin,fetchImpl)},auth:{storageKey:'taskflow-v2-staging-email',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:'implicit'}});
 return createTokenHashLifecycle(client,CALLBACK);
}

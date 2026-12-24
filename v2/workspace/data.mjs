// Preserve the existing exact loopback/key boundary. The shared core has no URL
// selection and receives only a client factory pinned by this local wrapper.
import {validateLocalConfig} from '../auth/local-client.mjs';
import {createOwnerScopedWorkspaceService} from './scoped-data.mjs';
export function createLocalWorkspaceService(createClient, authClient, {url,key,ownerId}) {
  validateLocalConfig(url,key);
  return createOwnerScopedWorkspaceService(authClient,ownerId,token=>createClient(url,key,{accessToken:async()=>token}));
}

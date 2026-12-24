import {validateLocalConfig,LOCAL_V2_URL} from '../auth/local-client.mjs';
import {execFileSync} from 'node:child_process';
export const PROJECT='taskflow-v2-disposable';
export const ACK='I_CONFIRM_DISPOSABLE_V2_ONLY';
function legacyRole(key, role){try{const parts=key.split('.');return parts.length===3&&JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8')).role===role;}catch{return false;}}
export function validateRun(env,argv){
 if(argv.length!==1||argv[0]!=='--run-disposable'||env.TASKFLOW_V2_TEST_CONFIRM!==ACK)throw Error('Explicit disposable V2 test confirmation required. No request sent.');
 const url=env.TASKFLOW_V2_TEST_URL;const publicKey=env.TASKFLOW_V2_LOCAL_PUBLIC_KEY;const adminKey=env.TASKFLOW_V2_LOCAL_ADMIN_KEY;
 validateLocalConfig(url,publicKey);
 if(typeof adminKey!=='string'||!(/^sb_secret_[A-Za-z0-9_-]+$/.test(adminKey)||legacyRole(adminKey,'service_role'))||adminKey===publicKey)throw Error('Provide the isolated local admin key separately. No request sent.');
 return {url:LOCAL_V2_URL,publicKey,adminKey};
}
// Verify the expected local Docker project and published gateway before requesting Auth.
// No inspection of container env values and no commands that change Docker state.
export function verifyDocker(run=(args)=>execFileSync('docker',args,{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:10000}).trim()){
 const endpoint=run(['context','inspect','--format','{{.Endpoints.docker.Host}}']);
 if(!/^(unix:\/\/|npipe:\/\/)/.test(endpoint))throw Error('Docker context is not a local socket/pipe. No request sent.');
 if(process.env.DOCKER_HOST&&!/^(unix:\/\/|npipe:\/\/)/.test(process.env.DOCKER_HOST))throw Error('Non-local Docker override. No request sent.');
 for(const part of ['db','auth','rest','kong'])if(run(['inspect','--format','{{.State.Running}}',`supabase_${part}_${PROJECT}`])!=='true')throw Error('Expected disposable Docker service missing or stopped. No request sent.');
 const ports=JSON.parse(run(['inspect','--format','{{json .NetworkSettings.Ports}}',`supabase_kong_${PROJECT}`]));
 // An explicit 127.0.0.1 bind is not guaranteed by CLI; require a matching port and tell
 // owner to keep Docker ports private. All SDK calls are additionally origin-restricted.
 if(!Object.values(ports||{}).flat().some(p=>p?.HostPort==='16421'&&['127.0.0.1','0.0.0.0','::','::1'].includes(p.HostIp)))throw Error('Disposable gateway is not published on expected port. No request sent.');
}
export function localFetch(fetchImpl=globalThis.fetch){return (input,init={})=>{const url=new URL(typeof input==='string'||input instanceof URL?input:input.url);if(url.origin!==LOCAL_V2_URL||url.username||url.password)throw Error('Blocked non-local request.');return fetchImpl(input,{...init,redirect:'error',signal:init.signal?AbortSignal.any([init.signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)});};}

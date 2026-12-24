import React from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
import {createLocalV2Client,createAuthService,validateLocalConfig,LOCAL_V2_URL} from '../auth/local-client.mjs';
import {createLocalWorkspaceService} from '../workspace/data.mjs';
import {Workspace} from './Workspace.jsx';
import {watchWorkspaceSession} from '../auth/session-watch.mjs';
import {EmailAccess} from './EmailAccess.jsx';
import {consumeCallback,createEmailBrowserService} from '../auth/email-browser.mjs';
import './style.css';
const root=createRoot(document.getElementById('root'));
const unified=document.documentElement.dataset.unified==='true';
const homeHref=unified?'/':null;
const goHome=()=>location.replace(unified?'/signin':'/');
const onAccountChange=unified?(authenticated=>{const path=authenticated?'/workspace':'/signin';if(location.pathname!==path)history.replaceState(null,'',path);}):null;
async function start(){const path=location.pathname;let callback;if(path==='/auth/callback'){try{callback=consumeCallback(location,history);}catch{root.render(<EmailAccess goHome={goHome} mode="invalid"/>);return;}}try{const response=await fetch('/config.json',{cache:'no-store'});if(!response.ok)throw Error();const config=await response.json();const {url,key}=validateLocalConfig(LOCAL_V2_URL,config.key);if(path==='/auth/callback'||path==='/auth/recover'){const service=createEmailBrowserService(createClient,{url,key});if(callback){try{await service.accept(callback);}catch{root.render(<EmailAccess goHome={goHome} mode="invalid"/>);return;}root.render(<EmailAccess goHome={goHome} mode={callback.type} service={service}/>);}else root.render(<EmailAccess goHome={goHome} mode="recover" service={service}/>);return;}const client=createLocalV2Client(createClient,{url,key});const auth=createAuthService(client);root.render(<Workspace homeHref={homeHref} onAccountChange={onAccountChange} connect={{...(config.deletionEnabled?{async deleteAccount(password,confirmation,owner){const {data,error}=await client.auth.getSession();if(error||data?.session?.user?.id!==owner||!data.session.access_token)throw Error('Deletion outcome uncertain');const r=await fetch('/account/delete',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({password,confirmation}),redirect:'error'});if(r.status===204)return true;if([400,401,429].includes(r.status))return false;throw Error('Deletion outcome uncertain');}}:{}),recover:()=>location.assign('/auth/recover'),signOut:()=>auth.signOut(),async signIn(email,password){const {id}=await auth.signIn(email,password);return {id,service:createLocalWorkspaceService(createClient,client,{url,key,ownerId:id}),onLost(handler){return watchWorkspaceSession(client,id,handler);}};}}}/>);}catch{root.render(<main className="login"><section className="login-card"><h1>Local workspace unavailable</h1><p>Start the isolated Supabase stack and supply its local public key. Hosted projects are not supported.</p>{unified&&<a className="home-link" href={homeHref}>Back to home</a>}</section></main>);}}
void start();

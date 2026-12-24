import React,{useState,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
import {assertFixtureOrigin,validateFixture} from './config.mjs';
import {createStagingFixtureConnection} from './adapter.mjs';
import {consumeFixtureCallback,createFixtureEmailService,reloadFixtureCallbackOnHashChange} from './email.mjs';
import {Workspace} from '../ui/Workspace.jsx';
import {EmailAccess} from '../ui/EmailAccess.jsx';
import '../ui/style.css';
const root=createRoot(document.getElementById('root'));
function Verify({proof,service}){
 const [mode,setMode]=useState('confirm'),[busy,setBusy]=useState(false);
 const used=useRef(false);
 if(mode!=='confirm')return <EmailAccess mode={mode} service={service} stagingFixture/>;
 return <main className="login"><section className="login-card"><h1>Confirm {proof.type==='invite'?'invitation':'recovery'}</h1><p>Staging test fixture. Continue to verify this fictional link. No real email is sent.</p><button disabled={busy} onClick={async()=>{if(used.current)return;used.current=true;setBusy(true);try{await service.accept(proof);setMode(proof.type);}catch{setMode('invalid');}}}>Verify link</button><button className="quiet" disabled={busy} onClick={()=>location.replace('/')}>Back to sign in</button></section></main>;
}
async function start(){
 try{
  assertFixtureOrigin(location.origin);
  const path=location.pathname;
  let proof=null;
  if(path==='/auth/callback'){
   try{proof=consumeFixtureCallback(location,history);}catch{root.render(<EmailAccess mode="invalid" stagingFixture/>);return;}
  }else if(!['/','/auth/recover'].includes(path)||location.search||(location.hash&&(path!=='/'||location.hash!=='#workspace-content')))throw Error('Unsupported staging route.');
  const response=await fetch('/config.json',{cache:'no-store',redirect:'error',credentials:'omit'});
  if(!response.ok)throw Error('Fixture configuration unavailable.');
  const config=validateFixture(await response.json(),location.origin);
  const options={config,observedOrigin:location.origin};
  if(path==='/auth/callback'||path==='/auth/recover'){
   const service=createFixtureEmailService(createClient,options);
   root.render(proof?<Verify proof={proof} service={service}/>:<EmailAccess mode="recover" service={service} stagingFixture/>);
   return;
  }
  const connect={...createStagingFixtureConnection(createClient,options),recover:()=>location.replace('/auth/recover')};
  root.render(<Workspace connect={connect} environmentLabel="Staging test fixture" loginDescription="Use a fictional approved test account. This fixture is not deployed; email delivery and account deletion are disabled."/>);
 }catch{
  root.render(<main className="login"><section className="login-card"><h1>Staging fixture unavailable</h1><p>This build only works on its reserved test origin with its pinned synthetic configuration. No hosted project is configured.</p></section></main>);
 }
}
window.addEventListener('hashchange',()=>reloadFixtureCallbackOnHashChange(location));
void start();

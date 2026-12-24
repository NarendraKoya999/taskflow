import React from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
import {assertPin} from './config.mjs';
import {createHostedQAConnection} from './adapter.mjs';
import {Workspace} from '../ui/Workspace.jsx';
import '../ui/style.css';
const root=createRoot(document.getElementById('root'));
try{
 if(!['/signin','/signin/','/workspace','/workspace/'].includes(location.pathname)||location.search||(location.hash&&location.hash!=='#workspace-content'))throw Error('Unexpected route');
 const pin=assertPin(__TASKFLOW_QA_PIN__,location.origin);
 const connect=createHostedQAConnection(createClient,pin,location.origin);
 root.render(<Workspace connect={connect} homeHref="/" environmentLabel="Hosted fictional QA" loginDescription="Authorized fictional test accounts only. Do not enter real client data. Sign up, recovery and account deletion are not enabled."/>);
}catch{
 root.render(<main className="login"><section className="login-card"><h1>QA workspace unavailable</h1><p>This build is pinned to its approved draft HTTPS address. No other origin or route can sign in.</p><a href="/">Home</a></section></main>);
}

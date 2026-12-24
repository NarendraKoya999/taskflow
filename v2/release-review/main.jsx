import React from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
import {FIXTURE,validateFixture} from '../staging/config.mjs';
import {createStagingFixtureConnection} from '../staging/adapter.mjs';
import {Workspace} from '../ui/Workspace.jsx';
import '../ui/style.css';
const root=createRoot(document.getElementById('root'));
try{
 if(!['/signin','/signin/','/workspace','/workspace/'].includes(location.pathname)||location.search||location.hash&&location.hash!=='#workspace-content')throw Error('Unexpected path');
 // Review build has no runtime config fetch or real endpoint. Exact origin must match.
 const config=validateFixture(FIXTURE,location.origin);
 const connect=createStagingFixtureConnection(createClient,{config,observedOrigin:location.origin});
 root.render(<Workspace connect={connect} homeHref="/" environmentLabel="Fictional QA review" loginDescription="Use only approved fictional test credentials. Recovery and account deletion are not enabled in this review."/>);
}catch{
 root.render(<main className="login"><section className="login-card"><h1>Release review unavailable</h1><p>This non-deployable review works only at its reserved test origin. No real account access is configured.</p><a href="/">Home</a></section></main>);
}

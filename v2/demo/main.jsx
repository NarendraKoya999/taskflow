import React from 'react';
import {createRoot} from 'react-dom/client';
import {Workspace} from '../ui/Workspace.jsx';
import {createDemoConnection} from './data.mjs';
import '../ui/style.css';
import './style.css';
createRoot(document.getElementById('root')).render(<Workspace fixture publicDemo environmentLabel="Public demo · fictional data" loginDescription="Try a freelancer’s task workspace with three sample clients. No sign-up or password is required." homeHref={['/demo','/demo/'].includes(location.pathname)?'/':null} connect={createDemoConnection()}/>);

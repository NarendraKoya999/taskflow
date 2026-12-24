// Synthetic isolated browser test fixture. Never included in production entry.
import React from 'react';import {createRoot} from 'react-dom/client';import {Workspace} from './Workspace.jsx';import './style.css';
const accounts=new Map();let signed=null;
function records(){if(!signed)throw Error();return accounts.get(signed);}
function bucket(name){return records()[name];}
const service={listProjects:async p=>bucket('projects').slice(p*100,p*100+100),listTasks:async p=>bucket('tasks').slice(p*100,p*100+100)};
for(const [singular,plural] of [['Project','projects'],['Task','tasks']]){service['create'+singular]=async value=>{if(value.title==='Fail request')throw Error();bucket(plural).push({...value});};service['update'+singular]=async(id,patch)=>{let row=bucket(plural).find(r=>r.id===id);if(!row)throw Error();Object.assign(row,patch);};service['delete'+singular]=async id=>{let rows=bucket(plural);let n=rows.findIndex(r=>r.id===id);if(n<0)throw Error();if(plural==='projects'&&bucket('tasks').some(t=>t.project_id===id))throw Error();rows.splice(n,1);};}
createRoot(document.getElementById('root')).render(<Workspace fixture connect={{async signIn(email,password){if(!['a@example.invalid','b@example.invalid'].includes(email)||password!=='fictional')throw Error();signed=email;if(!accounts.has(email))accounts.set(email,{projects:[],tasks:[]});return {id:email,service};},async signOut(){signed=null;}}}/>);

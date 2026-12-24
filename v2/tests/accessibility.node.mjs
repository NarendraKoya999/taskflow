import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';
import {mkdir} from 'node:fs/promises';
test('workspace focus, whitespace validation, pressed filters and live save feedback (simulated DOM)',async()=>{
 const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://127.0.0.1:3001'});
 for(const name of ['window','document','navigator','HTMLElement','Node','MutationObserver','FormData'])Object.defineProperty(globalThis,name,{value:name==='window'?dom.window:name==='document'?dom.window.document:dom.window[name],configurable:true,writable:true});
 await mkdir('build/v2-test',{recursive:true});await build({entryPoints:['v2/ui/Workspace.jsx'],outfile:'build/v2-test/Accessibility.mjs',bundle:true,packages:'external',platform:'node',format:'esm',jsx:'automatic'});
 const {default:React}=await import('react');const {Workspace}=await import('../../build/v2-test/Accessibility.mjs');const {render,screen,fireEvent,waitFor,cleanup}=await import('@testing-library/react');
 const projects=[],tasks=[];const service={listProjects:async()=>projects,listTasks:async()=>tasks,createProject:async v=>projects.push({...v}),createTask:async v=>tasks.push({...v})};
 const connect={async signIn(){return {id:'fictional',service};},async signOut(){}};
 try{
  render(React.createElement(Workspace,{connect,fixture:true}));const button=name=>screen.getByRole('button',{name,exact:true});const fill=(name,value)=>fireEvent.change(screen.getByLabelText(name,{exact:true}),{target:{value}});const click=async name=>{await waitFor(()=>assert.equal(button(name).disabled,false));fireEvent.click(button(name));};
  fill('Email','a@example.invalid');fill('Password','fictional');await click('Sign in');
  const heading=await screen.findByRole('heading',{name:'All projects',exact:true});await waitFor(()=>assert.equal(document.activeElement,heading));
  assert.equal(screen.getByRole('link',{name:'Skip to workspace'}).getAttribute('href'),'#workspace-content');
  fill('New project','   ');await click('Add project');assert.equal(screen.getByRole('alert').textContent,'Enter a project name.');assert.equal(screen.getByLabelText('New project').getAttribute('aria-invalid'),'true');assert.equal(projects.length,0);
  fill('New project','Synthetic project');await click('Add project');await screen.findByRole('button',{name:'Synthetic project'});await waitFor(()=>assert.equal(screen.getByRole('status').textContent,'Project saved.'));await waitFor(()=>assert.equal(document.activeElement,screen.getByLabelText('New project')));
  await click('Synthetic project');assert.equal(button('Synthetic project').getAttribute('aria-pressed'),'true');assert.equal(button('All projects').getAttribute('aria-pressed'),'false');
  fill('Task title','  ');await click('Create task');assert.equal(screen.getByRole('alert').textContent,'Enter a task title.');assert.equal(tasks.length,0);
  await click('All projects');fill('Task title','Synthetic task');await click('Create task');await screen.findByRole('heading',{name:'Synthetic task'});await waitFor(()=>assert.equal(screen.getByRole('status').textContent,'Task saved.'));await click('Edit Synthetic task');await waitFor(()=>assert.equal(document.activeElement,screen.getByLabelText('Task title')));
  await click('Sign out');const loginHeading=await screen.findByRole('heading',{name:'Sign in to TaskFlow'});await waitFor(()=>assert.equal(document.activeElement,loginHeading));
 }finally{cleanup();dom.window.close();}
});

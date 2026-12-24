import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {readFile,readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createDemoConnection} from '../demo/data.mjs';
test('public demo starts fresh, keeps edits isolated, and clears them on exit',async()=>{
 const a=createDemoConnection(),b=createDemoConnection();
 const {service:s}=await a.startDemo();
 const projects=await s.listProjects(0),tasks=await s.listTasks(0);
 assert.equal(projects.length,3);assert.equal(tasks.length,5);
 assert.deepEqual(await s.listTasks(1),[]);
 const temporary=crypto.randomUUID();await s.createTask({id:temporary,title:'Test demo',project_id:projects[0].id,status:'todo',priority:'low',due_date:null});assert.equal((await s.listTasks(0)).length,6);await s.deleteTask(temporary);assert.equal((await s.listTasks(0)).length,5);const id=tasks[0].id;await s.updateTask(id,{title:'Fictional revision',project_id:projects[1].id,status:'done'});
 assert.equal((await s.listTasks(0)).find(t=>t.id===id).title,'Fictional revision');
 assert.ok(!(await (await b.startDemo()).service.listTasks(0)).some(t=>t.title==='Fictional revision'));
 await a.signOut();await assert.rejects(s.listTasks(0));
 assert.ok(!(await (await a.startDemo()).service.listTasks(0)).some(t=>t.title==='Fictional revision'));
});
test('built public demo: no login fields, interactive sample status changes, filters, reset and no network/storage',async()=>{
 execFileSync(process.execPath,['v2/demo/build.mjs'],{stdio:'pipe'});
 const dir='build/v2-public-demo',files=await readdir(dir);
 assert.deepEqual(files.sort(),['THIRD-PARTY-NOTICES.txt','_headers','app.css','app.js','index.html','robots.txt']);
 const js=await readFile(dir+'/app.js','utf8'),headers=await readFile(dir+'/_headers','utf8');
 assert.match(headers,/connect-src 'none'/);
 const dom=new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>',{url:'https://demo.example.invalid/',runScripts:'outside-only',pretendToBeVisual:true});
 let network=0;dom.window.fetch=()=>{network++;throw Error('Unexpected network');};
 dom.window.XMLHttpRequest=function(){network++;throw Error('Unexpected network');};
 dom.window.confirm=()=>true;
 const {window}=dom,document=window.document,delay=()=>new Promise(r=>setTimeout(r,30));
 const find=(label)=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===label);
 const click=async(label)=>{const b=find(label);assert.ok(b,label);b.click();await delay();};
 try{
  // JSDOM does not execute module scripts; bundled entry has no imports/exports.
  window.eval(js);await delay();assert.match(document.body.textContent,/Explore TaskFlow V2/);
  assert.equal(document.querySelectorAll('input[type=password],input[type=email]').length,0);
  await click('Start demo');assert.match(document.body.textContent,/Fix mobile navigation/);
  await click('Overdue');assert.match(document.body.textContent,/Fix mobile navigation/);assert.ok(!document.body.textContent.includes('Review homepage content'));
  await click('Today');assert.match(document.body.textContent,/Review homepage content/);assert.ok(!document.body.textContent.includes('Fix mobile navigation'));
  await click('All tasks');const status=document.querySelector('select[aria-label="Move Fix mobile navigation"]');assert.ok(status);status.value='done';status.dispatchEvent(new window.Event('change',{bubbles:true}));await delay();assert.equal(document.querySelector('select[aria-label="Move Fix mobile navigation"]').value,'done');
  await click('Exit demo');assert.match(document.body.textContent,/Explore TaskFlow V2/);await click('Start demo');assert.equal(document.querySelector('select[aria-label="Move Fix mobile navigation"]').value,'todo');
  assert.equal(network,0);assert.equal(window.localStorage.length,0);assert.equal(window.sessionStorage.length,0);
  assert.equal(document.querySelectorAll('input[type=password],input[type=email]').length,0);
  assert.ok(!document.body.textContent.includes('Export my data'));
 }finally{window.close();}
});

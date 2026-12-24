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
 const {window}=dom,document=window.document;
 const find=(label)=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===label);
 const visible=(label)=>document.body.textContent.includes(label);
 const move=()=>document.querySelector('select[aria-label="Move Fix mobile navigation"]');
 const wait=async(predicate,label)=>{
  const until=Date.now()+5000;
  while(!predicate()&&Date.now()<until)await new Promise(r=>setTimeout(r,15));
  assert.ok(predicate(),label);
 };
 const click=async(label,predicate)=>{await wait(()=>find(label)&&!find(label).disabled,label+' available');find(label).click();await wait(predicate,label+' result');};
 try{
  // JSDOM does not execute module scripts; bundled entry has no imports/exports.
  window.eval(js);await wait(()=>visible('Explore TaskFlow V2')&&find('Start demo'),'demo entry');
  assert.equal(document.querySelectorAll('input[type=password],input[type=email]').length,0);
  await click('Start demo',()=>Boolean(move()));
  await click('Overdue',()=>visible('Fix mobile navigation')&&!visible('Review homepage content'));
  await click('Today',()=>visible('Review homepage content')&&!visible('Fix mobile navigation'));
  await click('All tasks',()=>Boolean(move())&&visible('Review homepage content'));
  const status=move();assert.ok(status);status.value='done';status.dispatchEvent(new window.Event('change',{bubbles:true}));
  await wait(()=>move()?.value==='done'&&move()?.closest('section.column')?.getAttribute('aria-label')==='Done','status moved');
  await click('Exit demo',()=>visible('Explore TaskFlow V2')&&Boolean(find('Start demo')));
  await click('Start demo',()=>move()?.value==='todo'&&move()?.closest('section.column')?.getAttribute('aria-label')==='To do');
  assert.equal(network,0);assert.equal(window.localStorage.length,0);assert.equal(window.sessionStorage.length,0);
  assert.equal(document.querySelectorAll('input[type=password],input[type=email]').length,0);
  assert.ok(!document.body.textContent.includes('Export my data'));
 }finally{window.close();}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {JSDOM} from 'jsdom';
import {serve} from '../ui/serve.mjs';
import {compilePublicDemo} from '../demo/build.mjs';
const wait=()=>new Promise(r=>setTimeout(r,45));
const close=server=>new Promise(r=>server.close(r));

test('unified local routes preserve distinct public/private access and network policies',async()=>{
 await assert.rejects(serve({fixture:true,unified:true,port:0}),/cannot use synthetic private sign-in/);
 await assert.rejects(serve({unified:true,port:0,key:'sb_secret_not_allowed'}),/public\/anon key only/);
 const server=await serve({unified:true,port:0,key:null});
 try{
  const port=server.address().port,origin=`http://127.0.0.1:${port}`;
  for(const path of ['/','/demo','/demo/','/privacy','/privacy/','/site.css','/demo/app.js','/demo/app.css','/robots.txt']){
   const r=await fetch(origin+path);assert.equal(r.status,200,path);assert.match(r.headers.get('content-security-policy'),/connect-src 'none'/);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(r.headers.get('referrer-policy'),'no-referrer');
  }
  const home=await(await fetch(origin+'/')).text(),privacy=await(await fetch(origin+'/privacy')).text();
  for(const path of ['/demo','/signin','/privacy'])assert.ok(home.includes(`href="${path}"`));
  assert.match(home,/fictional data, no account required/i);assert.match(privacy,/not an operational hosted service/);
  const demo=await(await fetch(origin+'/demo')).text();assert.match(demo,/src="\/demo\/app.js"/);assert.match(demo,/href="\/demo\/app.css"/);assert.doesNotMatch(demo,/data-unified|src="\/app.js"/);
  for(const path of ['/signin','/signup','/workspace','/auth/recover','/auth/callback?unexpected=1','/app.js','/app.css','/config.json']){
   const r=await fetch(origin+path);if(path==='/signup'){assert.equal(r.status,404);continue;}assert.equal(r.status,200,path);assert.match(r.headers.get('content-security-policy'),/connect-src 'self' http:\/\/127\.0\.0\.1:16421/);if(['/signin','/workspace','/auth/recover','/auth/callback?unexpected=1'].includes(path)){const text=await r.text();assert.match(text,/data-unified="true"/);assert.match(text,/src="\/app.js"/);assert.doesNotMatch(text,/Fix mobile navigation|Studio A|taskflow-mail/);}
  }
  assert.deepEqual(await(await fetch(origin+'/config.json')).json(),{key:null});
  for(const path of ['/missing','/demo/config.json','/demo/auth/callback','/account/delete'])assert.equal((await fetch(origin+path)).status,404,path);
  assert.equal((await fetch(origin+'/account/delete',{method:'POST'})).status,403);
  const foreign=await new Promise((resolve,reject)=>{const req=http.request({hostname:'127.0.0.1',port,path:'/demo',headers:{Host:'example.invalid'}},r=>{r.resume();resolve(r.statusCode);});req.on('error',reject);req.end();});assert.equal(foreign,403);
 }finally{await close(server);}
});

test('same public demo bundle works at canonical /demo; edits stay fictional, no credential prompts or storage',async()=>{
 const assets=await compilePublicDemo();
 const dom=new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>',{url:'http://127.0.0.1:3001/demo',runScripts:'outside-only',pretendToBeVisual:true});
 let requests=0;dom.window.fetch=()=>{requests++;throw Error('Unexpected request');};dom.window.XMLHttpRequest=function(){requests++;throw Error('Unexpected request');};
 const doc=dom.window.document;
 const click=async name=>{const b=[...doc.querySelectorAll('button')].find(x=>x.textContent.trim()===name);assert.ok(b,name);b.click();await wait();};
 try{
  dom.window.eval(Buffer.from(assets['app.js']).toString('utf8'));await wait();
  assert.equal(doc.querySelector('.home-link').getAttribute('href'),'/');
  assert.equal(doc.querySelectorAll('input[type=email],input[type=password]').length,0);
  await click('Start demo');assert.match(doc.body.textContent,/Fix mobile navigation/);assert.match(doc.body.textContent,/Studio A/);
  assert.equal(doc.querySelector('.home-link').getAttribute('href'),'/');
  const status=doc.querySelector('select[aria-label="Move Fix mobile navigation"]');status.value='done';status.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await wait();assert.equal(doc.querySelector('select[aria-label="Move Fix mobile navigation"]').value,'done');
  await click('Exit demo');await click('Start demo');assert.equal(doc.querySelector('select[aria-label="Move Fix mobile navigation"]').value,'todo');
  assert.equal(requests,0);assert.equal(dom.window.localStorage.length,0);assert.equal(dom.window.sessionStorage.length,0);
  assert.equal(doc.querySelectorAll('input[type=email],input[type=password]').length,0);
  assert.doesNotMatch(doc.body.textContent,/Export my data|Permanently delete my account/);
 }finally{dom.window.close();}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {assertPin,QA_ORIGIN,qaFetch,isQAEmail} from '../hosted-qa/config.mjs';
import {compileHostedQA} from '../hosted-qa/build.mjs';
import {JSDOM} from 'jsdom';
const pin={siteOrigin:QA_ORIGIN,apiOrigin:'https://abcdefghijklmnopqrst.supabase.co',publicKey:'sb_publishable_offline_test_only_1234'};
test('QA pins exact origin and publishable key; restricts paths, cookies and redirects',async()=>{
 assert.throws(()=>assertPin(pin,'https://taskflow-v2-by-narendra.netlify.app'));assert.throws(()=>assertPin({...pin,publicKey:'sb_secret_test'},QA_ORIGIN));assert.throws(()=>assertPin({...pin,adminKey:'x'},QA_ORIGIN));
 assert.equal(isQAEmail('ordinary@example.invalid'),false);assert.equal(isQAEmail('taskflow-hosted-qa-12345678-abcd-4abc-8abc-1234567890ab-a@example.invalid'),true);
 const calls=[];const f=qaFetch(pin,QA_ORIGIN,(u,o)=>calls.push([u,o]));
 assert.throws(()=>f(pin.apiOrigin+'/auth/v1/signup',{method:'POST'}));assert.throws(()=>f(pin.apiOrigin+'/auth/v1/recover',{method:'POST'}));assert.throws(()=>f('https://evil.invalid/rest/v1/tasks'));assert.throws(()=>f(pin.apiOrigin+'/storage/v1/object'));assert.throws(()=>f(pin.apiOrigin+'/rest/v1/other'));
 f(pin.apiOrigin+'/rest/v1/tasks',{method:'GET',redirect:'follow',credentials:'include'});assert.equal(calls[0][1].redirect,'error');assert.equal(calls[0][1].credentials,'omit');
});
test('QA artifact exactly pins public SDK origin, public routes remain disconnected, manifest integrity and startup route guard',async()=>{
 const {files,manifest}=await compileHostedQA(pin);
 assert.equal(manifest.siteOrigin,QA_ORIGIN);assert.ok(String(files['_headers']).includes('connect-src '+pin.apiOrigin));assert.ok(String(files['_headers']).includes("connect-src 'none'"));
 for(const [p,v] of Object.entries(files)){assert.equal(manifest.files[p],createHash('sha256').update(v).digest('hex'));if(!p.startsWith('private-assets/')&&p!=='_headers')assert.ok(!String(v).includes(pin.apiOrigin));}
 assert.ok(!Object.keys(files).some(p=>/config.json|_redirects|auth\/callback|auth\/recover|account\/delete|signup/.test(p)));
 const js=Buffer.from(files['private-assets/app.js']).toString('utf8');
 for(const [url,want] of [['https://taskflow-v2-by-narendra.netlify.app/signin/','QA workspace unavailable'],[QA_ORIGIN+'/signin/?bad=1','QA workspace unavailable'],[QA_ORIGIN+'/signin/','Sign in to TaskFlow']]){
  const dom=new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>',{url,runScripts:'outside-only',pretendToBeVisual:true});let requests=0;dom.window.fetch=()=>{requests++;throw Error('unexpected network');};
  try{dom.window.eval(js);const end=Date.now()+5000;while(!dom.window.document.body.textContent.includes(want)&&Date.now()<end)await new Promise(r=>setTimeout(r,15));assert.ok(dom.window.document.body.textContent.includes(want));assert.equal(requests,0);assert.equal(dom.window.localStorage.length,0);assert.equal(dom.window.sessionStorage.length,0);}
  finally{dom.window.close();}
 }
});

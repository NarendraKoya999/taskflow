import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compileReleaseReview,publicHeaders,privateHeaders} from '../release-review/build.mjs';
import {FIXTURE} from '../staging/config.mjs';
test('unified review build separates public demo and fictional workspace, is nondeployable and has no live configuration',async()=>{
 const {files,manifest}=await compileReleaseReview();
 assert.equal(manifest.deployable,false);assert.equal(manifest.approvedOrigin,null);
 assert.deepEqual(Object.keys(files).sort(),['404.html','_headers','demo/THIRD-PARTY-NOTICES.txt','demo/app.css','demo/app.js','demo/index.html','index.html','privacy/index.html','private-assets/app.css','private-assets/app.js','robots.txt','signin/index.html','site.css','workspace/index.html'].sort());
 for(const [p,v] of Object.entries(files))assert.equal(manifest.files[p],createHash('sha256').update(v).digest('hex'));
 for(const p of ['index.html','privacy/index.html','demo/index.html','demo/app.js'])assert.doesNotMatch(String(files[p]),/sb_publishable_|sb_secret_|\.supabase\.co|api\.taskflow-v2\.invalid/);
 assert.match(String(files['index.html']),/href="\/demo".*href="\/privacy".*href="\/signin"/s);
 assert.match(String(files['privacy/index.html']),/not an operational hosted service/);
 assert.match(String(files['signin/index.html']),/private-assets\/app.js/);
 assert.match(publicHeaders['Content-Security-Policy'],/connect-src 'none'/);
 assert.ok(privateHeaders['Content-Security-Policy'].includes('connect-src '+FIXTURE.apiOrigin));
 assert.doesNotMatch(String(files['_headers']),/^\/\*$/m);
 assert.doesNotMatch(String(files['private-assets/app.js']),/\.supabase\.co|sb_secret_[A-Za-z0-9_-]{10,}/);
 assert.ok(!Object.keys(files).some(p=>/callback|recover|account\/delete|signup|_redirects|config.json|netlify.toml/.test(p)));
});

test('review workspace startup refuses other origins, unsupported routes and query strings; reserved route renders sign-in without network',async()=>{
 const {JSDOM}=await import('jsdom');
 const {files}=await compileReleaseReview(),js=Buffer.from(files['private-assets/app.js']).toString('utf8');
 for(const [url,want] of [['https://wrong.taskflow-v2.invalid/signin/','Release review unavailable'],[FIXTURE.siteOrigin+'/auth/callback','Release review unavailable'],[FIXTURE.siteOrigin+'/signin/?unexpected=1','Release review unavailable'],[FIXTURE.siteOrigin+'/signin/','Sign in to TaskFlow'],[FIXTURE.siteOrigin+'/workspace/','Sign in to TaskFlow']]){
  const dom=new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>',{url,runScripts:'outside-only',pretendToBeVisual:true});let network=0;
  dom.window.fetch=()=>{network++;throw Error('Unexpected network');};
  try{dom.window.eval(js);const end=Date.now()+5000;while(!dom.window.document.body.textContent.includes(want)&&Date.now()<end)await new Promise(r=>setTimeout(r,15));assert.match(dom.window.document.body.textContent,new RegExp(want));assert.equal(network,0);assert.equal(dom.window.localStorage.length,0);assert.equal(dom.window.sessionStorage.length,0);assert.equal([...dom.window.document.querySelectorAll('button')].some(b=>b.textContent.includes('Forgot password')),false);}
  finally{dom.window.close();}
 }
});

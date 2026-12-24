// Read-only local release artifact checks. No Docker, Supabase calls, secrets,
// account creation, migrations, hosted writes or deployments.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {serve} from '../ui/serve.mjs';
const publicKey='sb_publishable_taskflow_release_fixture';
const pass=s=>console.log('PASS '+s);
const digest=b=>createHash('sha256').update(b).digest('hex');
async function check(fixture){
 const server=await serve({fixture,port:0,key:publicKey});
 try{
  const origin='http://127.0.0.1:'+server.address().port;
  const headers=async path=>{const r=await fetch(origin+path,{redirect:'error'});assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(r.headers.get('referrer-policy'),'no-referrer');assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);return r;};
  const html=await (await headers('/')).text(),js=await (await headers('/app.js')).text(),css=await (await headers('/app.css')).text();
  const config=await (await headers('/config.json')).json();assert.deepEqual(config,{key:fixture?null:publicKey});
  assert.match(html,/noindex,nofollow/);assert.match(html,/lang="en"/);assert.ok(js.length>1000&&css.length>100);
  assert.ok(!js.includes(publicKey));assert.ok(!/sb_secret_[A-Za-z0-9_-]{20,}/.test(js));
  assert.equal(js.includes('a@example.invalid'),fixture);assert.equal(js.includes('b@example.invalid'),fixture);
  assert.equal((await fetch(origin+'/account/delete',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:'{}'})).status,403);
  assert.equal((await fetch(origin+'/not-a-route')).status,404);
  assert.equal((await fetch(origin+'/auth/callback')).status,200);
  assert.equal((await fetch(origin+'/auth/recover')).status,200);
  pass((fixture?'fixture':'real entry')+' bundle, CSP, no-store, config separation, routes and disabled deletion endpoint');
  if(!fixture)console.log('Local bundle SHA-256 (evidence only): JS '+digest(js)+'; CSS '+digest(css));
 }finally{await new Promise((resolve,reject)=>server.close(err=>err?reject(err):resolve()));}
}
try{
 await check(false);await check(true);
 console.log('LOCAL RELEASE ARTIFACT CHECK PASSED. This is not a hosted deployment approval or security certification.');
}catch(err){console.error('LOCAL RELEASE ARTIFACT CHECK FAILED: '+(err?.name||'Error'));process.exitCode=1;}

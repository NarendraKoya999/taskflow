import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {FIXTURE,validateFixture,fixtureApiFetch} from '../staging/config.mjs';
import {checkCandidate} from '../staging/candidate.mjs';
import {createStagingFixtureConnection} from '../staging/adapter.mjs';
import {compileStagingFixture,STAGING_HEADERS} from '../staging/build.mjs';
import {validateLocalConfig,LOCAL_V2_URL} from '../auth/local-client.mjs';
const A='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',B='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',T='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
test('fixture exact pin forbids local, production, arbitrary origins, admin keys and extra fields',()=>{
 assert.equal(validateFixture({...FIXTURE},FIXTURE.siteOrigin),FIXTURE);
 for(const bad of [{...FIXTURE,apiOrigin:LOCAL_V2_URL},{...FIXTURE,apiOrigin:'https://kdqirzeoadjfyairdous.supabase.co'},{...FIXTURE,siteOrigin:'https://taskflow-by-narendra.netlify.app'},{...FIXTURE,publicKey:'sb_secret_synthetic'},{...FIXTURE,adminKey:'fake'},{...FIXTURE,apiOrigin:FIXTURE.apiOrigin+'/'}])assert.throws(()=>validateFixture(bad,FIXTURE.siteOrigin));
 for(const origin of ['http://127.0.0.1:3001','https://taskflow-by-narendra.netlify.app',FIXTURE.siteOrigin+'.example.com'])assert.throws(()=>validateFixture(FIXTURE,origin));
 assert.throws(()=>validateLocalConfig(FIXTURE.apiOrigin,FIXTURE.publicKey));
});
test('offline candidate check rejects V1 and existing staging refs, URL tricks and nonpublishable keys',()=>{
 const good={siteOrigin:'https://taskflow-v2-dedicated.netlify.app',apiOrigin:'https://abcdefghijklmnopqrst.supabase.co',publicKey:'sb_publishable_not_a_real_key'};
 assert.deepEqual(checkCandidate(good),{siteOrigin:good.siteOrigin,apiOrigin:good.apiOrigin});
 for(const bad of [{siteOrigin:'https://taskflow-by-narendra.netlify.app'},{siteOrigin:'https://taskflow-staging-by-narendra.netlify.app'},{siteOrigin:good.siteOrigin+'/path'},{apiOrigin:'https://kdqirzeoadjfyairdous.supabase.co'},{apiOrigin:'https://trmbwyumdxbkqjpkbfsh.supabase.co'},{apiOrigin:good.apiOrigin+'?a=b'},{apiOrigin:good.apiOrigin+'.other.example'},{publicKey:'sb_secret_not_a_real_key'}])assert.throws(()=>checkCandidate({...good,...bad}));
 assert.throws(()=>validateFixture(good,FIXTURE.siteOrigin));
});
test('API destination pin rejects cross-origin and redirects/cookies are disallowed',async()=>{
 const requests=[];const fetch=fixtureApiFetch(FIXTURE,FIXTURE.siteOrigin,async(input,init)=>{requests.push([input,init]);return new Response('{}');});
 for(const url of [LOCAL_V2_URL,'https://example.org','https://user@api.taskflow-v2.invalid/path',FIXTURE.apiOrigin+'/#x'])assert.throws(()=>fetch(url));
 await fetch(FIXTURE.apiOrigin+'/auth/v1/user',{redirect:'follow',credentials:'include'});assert.equal(requests.length,1);assert.equal(requests[0][1].redirect,'error');assert.equal(requests[0][1].credentials,'omit');
});
function fixture({owner=A,response=[{id:T,owner_id:A,title:'Synthetic'}]}={}){
 const calls=[],requests=[];
 const base={auth:{signInWithPassword:async args=>{calls.push(args.email);return {error:null};},getUser:async()=>({data:{user:{id:owner,email_confirmed_at:'2026-12-23'}}}),getSession:async()=>({data:{session:{access_token:'synthetic-token',user:{id:A}}}}),signOut:async()=>({error:null})}};
 const sdk=(url,key,opts)=>opts.auth?(calls.push(opts.auth),base):createClient(url,key,opts);
 const fetchImpl=async(input,init)=>{requests.push({url:String(input),headers:new Headers(init.headers),redirect:init.redirect});return new Response(JSON.stringify(response),{status:200,headers:{'Content-Type':'application/json'}});};
 return {calls,requests,connect:createStagingFixtureConnection(sdk,{config:FIXTURE,observedOrigin:FIXTURE.siteOrigin,fetchImpl})};
}
test('synthetic sign-in only, no persistence, no recovery/delete/signup, pinned owner REST',async()=>{
 const {calls,requests,connect}=fixture();assert.equal(calls[0].persistSession,false);assert.equal(calls[0].detectSessionInUrl,false);assert.equal(calls[0].storageKey,'taskflow-v2-staging-fixture');
 await assert.rejects(connect.signIn('real@example.com','password'));assert.equal(calls.length,1);
 for(const prop of ['recover','deleteAccount','signUp'])assert.equal(prop in connect,false);
 const session=await connect.signIn('a@example.invalid','password');assert.equal(session.id,A);assert.equal((await session.service.listTasks()).length,1);
 const req=requests[0],url=new URL(req.url);assert.equal(url.origin,FIXTURE.apiOrigin);assert.equal(url.searchParams.get('owner_id'),'eq.'+A);assert.equal(req.headers.get('authorization'),'Bearer synthetic-token');assert.equal(req.redirect,'error');
 assert.throws(()=>session.service.createTask({id:T,title:'x',owner_id:B}));
});
test('unexpected owner response or session fails closed',async()=>{
 const f=fixture({response:[{id:T,owner_id:B,title:'Foreign'}]});const session=await f.connect.signIn('a@example.invalid','password');await assert.rejects(session.service.listTasks());
 const g=fixture({owner:B});const other=await g.connect.signIn('b@example.invalid','password');await assert.rejects(other.service.listTasks());
});
test('independent nondeployable fixture build with manifest, headers and no local/fixture/admin entry',async()=>{
 const {files,manifest,inputs}=await compileStagingFixture();const js=Buffer.from(files['app.js']).toString();
 assert.equal(manifest.deployable,false);assert.deepEqual(JSON.parse(files['config.json']),FIXTURE);
 assert.deepEqual(Object.keys(files).sort(),['_headers','app.css','app.js','config.json','index.html']);
 assert.match(files['index.html'],/noindex,nofollow/);assert.match(STAGING_HEADERS['Content-Security-Policy'],/https:\/\/api\.taskflow-v2\.invalid/);
 assert.ok(!STAGING_HEADERS['Content-Security-Policy'].includes('unsafe-inline'));
 assert.ok(!js.includes('kdqirzeoadjfyairdous')&&!js.includes('trmbwyumdxbkqjpkbfsh')&&!js.includes('127.0.0.1:16421'));
 assert.ok(!/sb_secret_[A-Za-z0-9_-]{20,}/.test(js));
 for(const name of ['v2/ui/fixture.jsx','v2/ui/main.jsx','v2/ui/delete-account.mjs','v2/staging/candidate.mjs'])assert.ok(!inputs.some(x=>x.replaceAll('\\','/').endsWith(name)));
 for(const [name,bytes] of Object.entries(files))assert.equal(manifest.files[name],createHash('sha256').update(bytes).digest('hex'));
});

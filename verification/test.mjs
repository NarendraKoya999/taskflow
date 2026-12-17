import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import "./build.mjs";
const url="https://kdqirzeoadjfyairdous.supabase.co";
const hostname="taskflow-by-narendra.netlify.app";
const origin="https://"+hostname;
const env={SUPABASE_URL:url,TASKFLOW_PRODUCTION_TURNSTILE_SECRET:"mock-only"};
let handle, calls=0;
globalThis.Deno={env:{get:key=>env[key]},serve:handler=>{handle=handler;}};
const src=readFileSync("build/verification/index.js","utf8");
const load=s=>import("data:text/javascript;base64,"+Buffer.from(src).toString("base64")+"#"+s);
const good={success:true,"error-codes":[],hostname,action:"contact",challenge_ts:new Date().toISOString()};
let reply=good;
globalThis.fetch=async (endpoint,opts)=>{
  calls++;
  assert.equal(endpoint,"https://challenges.cloudflare.com/turnstile/v0/siteverify");
  assert.equal(opts.body.get("secret"),"mock-only");
  assert.equal(opts.body.get("response"),"fictional");
  return Response.json(reply);
};
const send=async (status,data={action:"contact",token:"fictional"},source=origin,method="POST")=>{
  const r=await handle(new Request(url+"/functions/v1/taskflow-verify-only",{
    method,headers:{origin:source,"content-type":"application/json"},
    body:method==="POST"?JSON.stringify(data):undefined
  }));
  assert.equal(r.status,status);
  assert.equal(r.headers.get("access-control-allow-origin"),origin);
  assert.equal(await r.text(),"");
};
await load(1);
await send(503);
env.TASKFLOW_VERIFY_ONLY="enabled";
await send(204,undefined,origin,"OPTIONS");
await send(405,undefined,origin,"GET");
await send(403,undefined,"https://example.invalid");
await send(400,{action:"contact",token:"fictional",email:"fake@example.invalid"});
await send(413,{action:"contact",token:"x".repeat(4200)});
await send(400,{action:"other",token:"fictional"});
assert.equal(calls,0);
await send(204);
reply={...good,action:"waitlist"};
await send(204,{action:"waitlist",token:"fictional"});
await send(400);
reply={...good,hostname:"another.example"};
await send(400);
reply={...good,challenge_ts:new Date(Date.now()-360000).toISOString()};
await send(400);
reply={success:false,"error-codes":["timeout-or-duplicate"]};
await send(400);
assert.equal(calls,6);
delete env.TASKFLOW_PRODUCTION_TURNSTILE_SECRET;
await load(2);
await send(503);
assert.equal(calls,6);
console.log("Verification-only bundle passed 14 mocked request checks. No hosted requests.");

// Run the browser callbacks against the same compiled handler, entirely offline.
const { runInNewContext } = await import("node:vm");
env.TASKFLOW_PRODUCTION_TURNSTILE_SECRET="mock-only";
await load(3);
const buttons=["contact","waitlist"].map(value=>({value,disabled:true}));
let options;
const output={};
const page={
  document:{querySelector:()=>output, querySelectorAll:()=>buttons},
  location:{origin},AbortSignal,
  window:{turnstile:{render:(_,opts)=>{options=opts;return "id";},remove:()=>{}}},
  fetch:(endpoint,opts)=>{
    assert.equal(endpoint,url+"/functions/v1/taskflow-verify-only");
    assert.equal(opts.credentials,"omit");
    assert.equal(opts.redirect,"error");
    return handle(new Request(endpoint,{...opts,headers:{...opts.headers,origin}}));
  }
};
runInNewContext(readFileSync("verification/security-check.js","utf8"),page);
page.window.ready();
for(const b of buttons){
  b.onclick();
  assert.equal(options.action,b.value);
  assert.equal(b.disabled,true);
  reply={...good,action:b.value};
  await options.callback("fictional");
  assert.match(output.textContent,/^Verified /);
  assert.equal(b.disabled,false);
}
buttons[0].onclick();
reply={...good,success:false,"error-codes":["invalid-input-response"]};
await options.callback("fictional");
assert.equal(output.textContent,"Verification did not pass.");
assert.equal(calls,9);
console.log("Both page actions and rejection passed in an offline browser simulation.");

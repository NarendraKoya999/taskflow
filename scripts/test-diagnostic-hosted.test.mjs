import test from "node:test";
import https from "node:https";
import { EventEmitter } from "node:events";
import assert from "node:assert/strict";
import { approvedOrigin, config, createHarness, main, transport } from "./test-diagnostic-hosted.mjs";

const origin = "https://taskflow-compat.netlify.app";
const now = Date.parse("2026-12-15T12:00:00.000Z");
const token = "ab".repeat(32); // synthetic fixture, never a hosted credential
const env = { TASKFLOW_HOSTED_TEST_APPROVED:"true", TASKFLOW_HOSTED_TEST_ORIGIN:origin,
  TASKFLOW_HOSTED_TEST_CONFIRM_ORIGIN:origin };
const activeEnv = {...env, TASKFLOW_HOSTED_TEST_TOKEN:token,
  TASKFLOW_HOSTED_TEST_EXPIRES_AT:new Date(now+1800000).toISOString()};
const headers = {"cache-control":"no-store"};
const result = (status, value) => ({status,headers,body:JSON.stringify(value)});
const rejection = status => result(status,{ok:false});
const disabled = result(503,{success:false,message:"Submissions are temporarily unavailable."});

test("plan and invalid CLI make zero transport calls", async () => {
  let calls=0;
  const send=async()=>{calls++;throw Error("unexpected");};
  assert.equal(await main([],{},()=>{},send),0);
  assert.equal(await main(["--plan"],activeEnv,()=>{},send),0);
  assert.equal(await main(["--execute","active"],{},()=>{},send),1);
  assert.equal(calls,0);
});
test("canonical approved project origins only", () => {
  assert.equal(approvedOrigin(origin),origin);
  assert.equal(approvedOrigin("https://taskflow-compat-123.netlify.app"),"https://taskflow-compat-123.netlify.app");
  for(const value of [undefined,"http://taskflow-compat.netlify.app",origin+"/",origin+":443",
    origin+"?x=1",origin+"#x","https://taskflow-compat.netlify.app.evil.invalid",
    "https://other.netlify.app","https://user@taskflow-compat.netlify.app",
    "https://abc--taskflow-compat.netlify.app"," "+origin,origin+"\n"])
    assert.throws(()=>approvedOrigin(value));
});
test("requires explicit approval and exact origin confirmation",()=>{
  assert.throws(()=>config({...env,TASKFLOW_HOSTED_TEST_APPROVED:"1"},"disabled",now));
  assert.throws(()=>config({...env,TASKFLOW_HOSTED_TEST_CONFIRM_ORIGIN:"https://other.netlify.app"},"disabled",now));
  assert.throws(()=>config(activeEnv,"disabled",now));
  assert.throws(()=>config(env,"active",now));
});
test("strict deadline and synthetic credential format",()=>{
  assert.equal(config(activeEnv,"active",now).expires,now+1800000);
  for(const delta of [-1,0,1800001]) assert.throws(()=>config({...activeEnv,
    TASKFLOW_HOSTED_TEST_EXPIRES_AT:new Date(now+delta).toISOString()},"active",now));
  assert.throws(()=>config({...activeEnv,TASKFLOW_HOSTED_TEST_TOKEN:"A".repeat(64)},"active",now));
  assert.throws(()=>config({...activeEnv,TASKFLOW_HOSTED_TEST_EXPIRES_AT:"2026-12-15T12:30:00Z"},"active",now));
  assert.equal(config({...activeEnv,TASKFLOW_HOSTED_TEST_EXPIRES_AT:new Date(now).toISOString()},"expired",now).expires,now);
});
test("disabled run 12 requests, no real auth and no valid lead payloads",async()=>{
  const events=[], calls=[];
  const h=createHarness(config(env,"disabled",now),async(url,opts)=>{
    calls.push([url.href,opts]);
    assert.equal(url.origin,origin);
    if(url.pathname==="/") return {status:200,headers:{},body:"Less chaos"};
    if(url.pathname==="/privacy") return {status:200,headers:{},body:"Preview privacy notice"};
    if(url.pathname.endsWith("waitlist")||url.pathname.endsWith("contact")){
      assert.equal(opts.body,"{}");
      assert.equal(opts.headers["x-taskflow-diagnostic-token"],undefined);
      return disabled;
    }
    return opts.method==="HEAD"?{status:404,headers,body:""}:rejection(404);
  },e=>events.push(e));
  assert.equal((await h.run()).requests,12);
  assert.equal(calls.length,12);
  assert.equal(events.length,12);
  await assert.rejects(()=>h.run());
});
test("unexpected response stops without retries or raw data in report",async()=>{
  let calls=0;const events=[];
  const h=createHarness(config(env,"disabled",now),async()=>{
    calls++;return {status:302,headers:{location:"https://example.invalid"},body:token};
  },e=>events.push(e));
  await assert.rejects(()=>h.run());
  assert.equal(calls,1);
  assert.equal(JSON.stringify(events).includes(token),false);
});
test("active comparisons and bounded concurrency using synthetic transport",async()=>{
  const events=[];let running=0, peak=0,calls=0;
  const h=createHarness(config(activeEnv,"active",now),async(url,opts)=>{
    calls++;running++;peak=Math.max(peak,running);
    await new Promise(resolve=>setImmediate(resolve));running--;
    assert.equal(url.origin,origin);
    if(url.pathname!=="/api/internal/client-context-check") return disabled;
    if(opts.method==="HEAD") return {status:404,headers,body:""};
    if(opts.method!=="POST") return rejection(404);
    if(opts.headers["x-taskflow-diagnostic-token"]!==token||opts.headers.origin!==origin) return rejection(403);
    if(opts.headers["content-type"]!=="application/json") return rejection(415);
    const encoding=opts.headers["content-encoding"];
    if(encoding!==undefined && encoding.toLowerCase()!=="identity") return rejection(415);
    if(opts.body.length>512) return rejection(413);
    let v;try{v=JSON.parse(opts.body);}catch{return rejection(400);}
    if(v.challenge.length!==64)return rejection(400);
    return result(200,{ok:true,family:4,fingerprint:v.challenge});
  },e=>events.push(e),()=>now);
  const summary=await h.run();
  assert.equal(summary.requests,calls);
  assert.equal(peak,4);
  assert.equal(calls,37);
  assert.equal(JSON.stringify(events).includes(token),false);
  assert.equal(events.every(e=>e.passed===true),true);
  assert.equal(events.some(e=>"fingerprint" in e),false);
});
test("expired active clock stops before first request",async()=>{
  let calls=0;
  const h=createHarness(config(activeEnv,"active",now),async()=>{calls++;},()=>{},()=>now+1800000);
  await assert.rejects(()=>h.run());
  assert.equal(calls,0);
});
test("provider error is sanitized",async()=>{
  const events=[];
  const h=createHarness(config(env,"disabled",now),async()=>{throw Error(token);},e=>events.push(e));
  await assert.rejects(()=>h.run(),/Hosted verification stopped/);
  assert.equal(JSON.stringify(events).includes(token),false);
});

test("transport never follows redirects and validates TLS",async t=>{
  let calls=0;
  t.mock.method(https,"request",(url,opts,callback)=>{
    calls++;
    assert.equal(url.origin,origin);
    assert.equal(opts.rejectUnauthorized,true);
    assert.equal(opts.agent,false);
    const req=new EventEmitter();
    req.destroy=()=>{};
    req.end=()=>{
      const res=new EventEmitter();
      res.statusCode=302;res.headers={location:"https://example.invalid"};
      callback(res);res.emit("end");
    };
    return req;
  });
  assert.equal((await transport(new URL(origin),{method:"GET",headers:{}})).status,302);
  assert.equal(calls,1);
});
test("transport times out and destroys a stalled request",async t=>{
  let destroyed=0,calls=0;
  t.mock.method(https,"request",()=>{
    calls++;const req=new EventEmitter();
    req.destroy=()=>{destroyed++;};req.end=()=>{};
    return req;
  });
  await assert.rejects(()=>transport(new URL(origin),{method:"GET",headers:{}},10));
  assert.equal(destroyed,1);assert.equal(calls,1);
});
test("transport rejects oversized responses",async t=>{
  let destroyed=0;
  t.mock.method(https,"request",(_url,_opts,callback)=>{
    const req=new EventEmitter();
    req.destroy=()=>{destroyed++;};
    req.end=()=>{
      const res=new EventEmitter();
      res.destroy=()=>{};
      callback(res);
      res.emit("data",Buffer.alloc(1024*1024+1));
    };
    return req;
  });
  await assert.rejects(()=>transport(new URL(origin),{method:"GET",headers:{}}));
  assert.equal(destroyed,1);
});
test("active response arriving after deadline is not accepted",async()=>{
  let time=now,calls=0;
  const h=createHarness(config(activeEnv,"active",now),async()=>{
    calls++;time=now+1800000;return disabled;
  },()=>{},()=>time);
  await assert.rejects(()=>h.run());
  assert.equal(calls,1);
});

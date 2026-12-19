import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { fixtures, relayAllowed } from "./staging.mjs";
const base = process.argv[2];
if (!relayAllowed(base))
  throw Error("Specify the exact staging Worker origin.");
const root = "build/submission-staging/";
mkdirSync(root + "public", { recursive: true });
const save = (name, text) => writeFileSync(root + name, text);
save(
  "worker/wrangler.json",
  JSON.stringify(
    {
      name: "taskflow-submit-staging",
      main: "index.mjs",
      compatibility_date: "2026-06-01",
      compatibility_flags: ["nodejs_compat", "fetch_redirect_error"],
      workers_dev: true,
      preview_urls: false,
      vars: { TASKFLOW_RELAY_ORIGIN: base, TASKFLOW_RELAY_ENABLED: "false" },
      ratelimits: [
        {
          name: "SUBMISSION_LIMIT",
          namespace_id: "782013",
          simple: { limit: 6, period: 60 },
        },
      ],
    },
    null,
    2,
  ),
);
save(
  "public/_headers",
  readFileSync("staging/public/_headers", "utf8").replace(
    "connect-src 'self'",
    "connect-src 'self' " + base,
  ),
);
save(
  "public/index.html",
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TaskFlow staging check</title>
<style>body{font:18px/1.55 system-ui;max-width:34rem;margin:10vh auto;padding:1rem;color:#14324c}button{padding:12px;margin:8px 0}</style>
<main><h1>TaskFlow staging check</h1><p>Each test saves only fictional details for taskflow-test@example.invalid in the test database. No email is sent. Cloudflare processes browser signals and IP addresses to check for spam.</p>
<button data-action="waitlist">Test waitlist</button> <button data-action="contact">Test contact</button><div id="widget"></div><p role="status">Choose one test.</p></main><script src="/check.js"></script></html>`,
);
save(
  "public/check.js",
  `const base=${JSON.stringify(base)},fixtures=${JSON.stringify(fixtures)};
const statusText=document.querySelector('[role=status]');
const fail=()=>statusText.textContent="Test unavailable. Refresh to try again.";
for(const button of document.querySelectorAll("button"))button.onclick=()=>{
 const action=button.dataset.action;
 document.querySelectorAll("button").forEach(b=>b.disabled=true);
 statusText.textContent="Complete the Cloudflare check.";
 const s=document.createElement("script");
 s.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
 s.onerror=fail;
 s.onload=()=>window.turnstile.render("#widget",{action,sitekey:"0x4AAAAAAGxQ5iQaj1UTO1v6","error-callback":fail,"expired-callback":fail,
 callback:async turnstileToken=>{
 try{
 const res=await fetch(base+"/api/"+action,{method:"POST",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",headers:{"content-type":"application/json"},body:JSON.stringify({...fixtures[action],submissionId:action==="contact"?crypto.randomUUID():undefined,turnstileToken}),signal:AbortSignal.timeout(22000)});
 if(res.status!==(action==="contact"?201:200)||(await res.json()).success!==true)return fail();
 statusText.textContent="Accepted "+action+". Refresh before the next test.";
 }catch{fail()}
 }});
 document.head.appendChild(s);
};`,
);

import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";

const origin = "http://127.0.0.1:3000";
const token = process.env.LEAD_TEST_TOKEN;
if (process.env.SUPABASE_URL !== "http://127.0.0.1:15421" || process.env.LEAD_INTEGRATION_TEST_MODE !== "true" || process.env.LEAD_SUBMISSIONS_ENABLED !== "true" || process.env.NEXT_PUBLIC_SITE_URL !== origin || !/^[a-f0-9]{64}$/.test(process.env.RATE_LIMIT_HMAC_SECRET ?? "") || !/^[a-f0-9]{64}$/.test(token ?? "")) {
  throw new Error("Requires isolated local test configuration. Hosted writes are prohibited.");
}
if (process.env.TURNSTILE_TEST_MODE !== "true" || process.env.TURNSTILE_SECRET_KEY !== "1x0000000000000000000000000000000AA") throw new Error("Requires official passing dummy key in isolated test mode.");
const replayKey = process.env.TURNSTILE_REPLAY_HMAC_SECRET;
assert.ok(/^[a-f0-9]{64}$/.test(replayKey ?? ""), "Requires dedicated replay key");
assert.ok(![token, process.env.RATE_LIMIT_HMAC_SECRET, process.env.SUPABASE_SECRET_KEY, process.env.TURNSTILE_SECRET_KEY].includes(replayKey), "Replay key must be independent");
const newId = () => randomBytes(16).toString("hex");
const hash = id => createHmac("sha256", Buffer.from(replayKey, "hex")).update("taskflow:turnstile-test-challenge:v1\0").update(id).digest("hex");
const clientHash = createHmac("sha256", Buffer.from(process.env.RATE_LIMIT_HMAC_SECRET, "hex")).update("taskflow:client-ip:v1\0" + "127.0.0.1").digest("hex");
const sql = query => execFileSync("docker", ["exec", "-e", "PGOPTIONS=-c statement_timeout=5000", "supabase_db_taskflow-db-test", "psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres", "-c", query], { encoding: "utf8", timeout: 10000 }).trim();
const counts = () => sql("select (select count(*) from public.waitlist_subscribers), (select count(*) from public.contact_inquiries), (select count(*) from taskflow_private.turnstile_redemptions)");
const quota = () => sql("select json_build_array((select json_agg(row_to_json(q) order by endpoint) from (select endpoint, window_start, hits from taskflow_private.submission_limits) q), (select json_agg(row_to_json(q) order by endpoint) from (select endpoint, window_start, hits from taskflow_private.client_submission_limits where client_hash='"+clientHash+"') q))");
const baseline = counts().split("|").map(Number);
const baselineQuota = quota();
assert.equal(baseline[2], 0, "Requires empty isolated redemption ledger; allow retention to run, never clear unknown records");
assert.ok(baseline.every(Number.isSafeInteger));
const turnstileToken = "XXXX.DUMMY.TOKEN.XXXX";
const email = "test-" + randomUUID() + "@example.invalid";
console.log("Synthetic test identifier: " + email);
let passed = 0;
const timings = [];
const redeemedIds = new Set();
async function check(label, endpoint, payload, expected, overrides = {}, id = newId()) {
  const start = performance.now();
  const response = await fetch(origin + "/api/" + endpoint, {
    method: "POST", redirect: "error",
    headers: { Origin: origin, "Content-Type": "application/json", "x-taskflow-test-token": token, "x-taskflow-test-challenge": id, ...overrides },
    body: typeof payload === "string" ? payload : JSON.stringify({ turnstileToken, ...payload }),
    signal: AbortSignal.timeout(21000),
  });
  const data = await response.json();
  assert.equal(response.status, expected, label);
  assert.equal(data.success, expected >= 200 && expected < 300, label);
  if (expected === 400 && label.includes("replay")) assert.equal(data.message, "Please complete a fresh security check.", label);
  assert.equal(response.headers.get("cache-control"), "no-store", label);
  if (expected === 429) assert.equal(response.headers.get("retry-after"), "60");
  const ms = Math.round(performance.now() - start);
  timings.push(ms);
  passed++;
  if (expected === 200 || expected === 201 || expected === 429) redeemedIds.add(id);
  console.log("PASS: " + label + " (" + ms + " ms)");
  return data;
}
await check("Missing test token rejected", "waitlist", {}, 503, {"x-taskflow-test-token": ""});
await check("Wrong origin rejected", "waitlist", {}, 403, {Origin:"https://example.invalid"});
await check("Wrong content type rejected", "waitlist", {}, 415, {"Content-Type":"text/plain"});
await check("Malformed JSON rejected", "waitlist", "{", 400);
await check("Oversized body rejected", "waitlist", "x".repeat(16385), 413);
await check("Invalid email rejected", "waitlist", {email:"bad",consent:true}, 400);
await check("Missing consent rejected", "waitlist", {email,consent:false}, 400);
await check("Honeypot rejected", "waitlist", {email,consent:true,website:"spam"}, 400);
await check("Unknown field rejected", "waitlist", {email,consent:true,extra:true}, 400);
await check("Missing waitlist challenge rejected", "waitlist", {email,consent:true,turnstileToken:undefined}, 400);
await check("Invalid waitlist challenge rejected", "waitlist", {email,consent:true,turnstileToken:"invalid-token"}, 400);
await check("Oversized challenge rejected", "waitlist", {email,consent:true,turnstileToken:"x".repeat(2049)}, 400);
const contact = {submissionId:randomUUID(),name:"Demo User",email,subject:"Synthetic test",message:"Fictional test message only."};
await check("Missing contact challenge rejected", "contact", {...contact,turnstileToken:undefined}, 400);
await check("Invalid contact challenge rejected", "contact", {...contact,turnstileToken:"invalid-token"}, 400);
await check("Malformed synthetic identity rejected", "waitlist", {email,consent:true}, 503, {}, "bad");
await check("Malformed contact synthetic identity rejected", "contact", contact, 503, {}, "bad");
assert.deepEqual(counts().split("|").map(Number), baseline, "Validation must not write leads or ledger rows");
assert.equal(quota(), baselineQuota, "Validation must not consume quotas");
const delay = (60_000 - Date.now() % 60_000) % 60_000 + 1000;
console.log("Waiting for the next fixed quota window (local tests only).");
await new Promise(resolve => setTimeout(resolve, delay));
const windowStart = sql("select extract(epoch from date_trunc('minute',clock_timestamp()))::bigint");
const waitId = newId(), contactId = newId();
const first = await check("Waitlist insert", "waitlist", {email,consent:true}, 200, {}, waitId);
const q1 = quota(), c1 = counts();
await check("Waitlist same-endpoint replay", "waitlist", {email:"replay-"+email,consent:true}, 400, {}, waitId);
await check("Waitlist to contact replay", "contact", contact, 400, {}, waitId);
assert.equal(quota(), q1, "Waitlist replays must not consume quotas");
assert.equal(counts(), c1, "Waitlist replays must not write rows");
console.log("PASS: waitlist replay database invariants");
const second = await check("Duplicate waitlist", "waitlist", {email:email.toUpperCase(),consent:true}, 200);
assert.deepEqual(first, second);
await check("Third waitlist admission", "waitlist", {email:"third-"+email,consent:true}, 200);
await check("Fourth waitlist rejected despite spoofed IP", "waitlist", {email:"blocked-"+email,consent:true}, 429, {"x-forwarded-for":"192.0.2.99","x-real-ip":"192.0.2.99","cf-connecting-ip":"192.0.2.99"});
await check("Short contact message rejected", "contact", {submissionId:randomUUID(),name:"Demo User",email,subject:"Test",message:"short"}, 400);
await check("Contact insert", "contact", {submissionId:randomUUID(),name:"Demo User",email,subject:"Synthetic integration test",message:"Fictional test message only."}, 201, {}, contactId);
const q2 = quota(), c2 = counts();
await check("Contact same-endpoint replay", "contact", contact, 400, {}, contactId);
await check("Contact to waitlist replay", "waitlist", {email:"replay-"+email,consent:true}, 400, {}, contactId);
assert.equal(quota(), q2, "Contact replays must not consume quotas");
assert.equal(counts(), c2, "Contact replays must not write rows");
console.log("PASS: contact replay database invariants");
await check("Second contact admission", "contact", {submissionId:randomUUID(),name:"Demo User",email,subject:"Synthetic integration test",message:"Second fictional test message."}, 201);
await check("Third contact rejected despite spoofed IP", "contact", {submissionId:randomUUID(),name:"Demo User",email,subject:"Synthetic integration test",message:"Blocked fictional test message."}, 429, {"x-forwarded-for":"192.0.2.99"});
assert.equal(sql("select extract(epoch from date_trunc('minute',clock_timestamp()))::bigint"), windowStart, "Quota assertions crossed a database minute boundary; do not blindly rerun");
assert.equal(redeemedIds.size, 7);
assert.deepEqual(counts().split("|").map(Number), [baseline[0]+2,baseline[1]+2,7]);
const expectedHashes = [...redeemedIds].map(hash).sort();
const actualHashes = sql("select token_hash from taskflow_private.turnstile_redemptions order by token_hash").split(/\r?\n/);
assert.deepEqual(actualHashes, expectedHashes, "Ledger must contain exactly the expected HMACs");
assert.equal(sql("select count(*) from taskflow_private.turnstile_redemptions where expires_at=redeemed_at+interval '10 minutes'"),"7");
for (const [endpoint,hits] of [["waitlist",3],["contact",2]]) {
  assert.equal(sql("select hits from taskflow_private.client_submission_limits where endpoint='"+endpoint+"' and client_hash='"+clientHash+"' and extract(epoch from window_start)="+windowStart),String(hits));
  assert.equal(sql("select hits from taskflow_private.submission_limits where endpoint='"+endpoint+"' and extract(epoch from window_start)="+windowStart),String(hits));
}
assert.equal(sql("select count(*) from public.waitlist_subscribers where email in ('"+email+"','third-"+email+"')"),"2");
assert.equal(sql("select count(*) from public.contact_inquiries where email='"+email+"'"),"2");
console.log("PASS: exact ledger hashes, expiry, lead counts and quota counts");
console.log("PASS: " + passed + " HTTP checks; maximum response " + Math.max(...timings) + " ms");
console.log("Retain evidence; fingerprints expire via Cron. No cleanup or hosted writes performed.");

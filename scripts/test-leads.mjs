import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const origin = "http://127.0.0.1:3000";
const token = process.env.LEAD_TEST_TOKEN;
if (process.env.SUPABASE_URL !== "http://127.0.0.1:15421" || process.env.LEAD_INTEGRATION_TEST_MODE !== "true" || process.env.LEAD_SUBMISSIONS_ENABLED !== "true" || process.env.NEXT_PUBLIC_SITE_URL !== origin || !/^[a-f0-9]{64}$/.test(process.env.RATE_LIMIT_HMAC_SECRET ?? "") || !/^[a-f0-9]{64}$/.test(token ?? "")) {
  throw new Error("Requires isolated local test configuration. Hosted writes are prohibited.");
}
if (process.env.TURNSTILE_TEST_MODE !== "true" || process.env.TURNSTILE_SECRET_KEY !== "1x0000000000000000000000000000000AA") throw new Error("Requires official passing dummy key in isolated test mode.");
const turnstileToken = "XXXX.DUMMY.TOKEN.XXXX";
const email = "test-" + randomUUID() + "@example.invalid";
async function check(label, endpoint, payload, expected, overrides = {}) {
  const response = await fetch(origin + "/api/" + endpoint, {
    method: "POST", redirect: "error",
    headers: { Origin: origin, "Content-Type": "application/json", "x-taskflow-test-token": token, ...overrides },
    body: typeof payload === "string" ? payload : JSON.stringify({ turnstileToken, ...payload }),
    signal: AbortSignal.timeout(12000),
  });
  const data = await response.json();
  assert.equal(response.status, expected, label);
  assert.equal(data.success, expected >= 200 && expected < 300, label);
  assert.equal(response.headers.get("cache-control"), "no-store", label);
  if (expected === 429) assert.equal(response.headers.get("retry-after"), "60");
  console.log("PASS: " + label);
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
// Start quota-sensitive requests near the beginning of a fresh minute.
const delay = (60_000 - Date.now() % 60_000) % 60_000 + 1_000;
console.log("Waiting for the next fixed quota window (local tests only).");
await new Promise(resolve => setTimeout(resolve, delay));
const windowStart = Math.floor(Date.now() / 60_000);
await check("Missing waitlist challenge rejected", "waitlist", {email,consent:true,turnstileToken:undefined}, 400);
await check("Invalid waitlist challenge rejected", "waitlist", {email,consent:true,turnstileToken:"invalid-token"}, 400);
await check("Oversized challenge rejected", "waitlist", {email,consent:true,turnstileToken:"x".repeat(2049)}, 400);
const contact = {name:"Demo User",email,subject:"Synthetic test",message:"Fictional test message only."};
await check("Missing contact challenge rejected", "contact", {...contact,turnstileToken:undefined}, 400);
await check("Invalid contact challenge rejected", "contact", {...contact,turnstileToken:"invalid-token"}, 400);
const first = await check("Waitlist insert", "waitlist", {email,consent:true}, 200);
const second = await check("Duplicate waitlist", "waitlist", {email:email.toUpperCase(),consent:true}, 200);
assert.deepEqual(first, second);
await check("Third waitlist admission", "waitlist", {email:"third-"+email,consent:true}, 200);
await check("Fourth waitlist rejected despite spoofed IP", "waitlist", {email:"blocked-"+email,consent:true}, 429, {"x-forwarded-for":"192.0.2.99","x-real-ip":"192.0.2.99","cf-connecting-ip":"192.0.2.99"});
await check("Short contact message rejected", "contact", {name:"Demo User",email,subject:"Test",message:"short"}, 400);
await check("Contact insert", "contact", {name:"Demo User",email,subject:"Synthetic integration test",message:"Fictional test message only."}, 201);
await check("Second contact admission", "contact", {name:"Demo User",email,subject:"Synthetic integration test",message:"Second fictional test message."}, 201);
await check("Third contact rejected despite spoofed IP", "contact", {name:"Demo User",email,subject:"Synthetic integration test",message:"Blocked fictional test message."}, 429, {"x-forwarded-for":"192.0.2.99"});
assert.equal(Math.floor(Date.now() / 60_000), windowStart, "Quota assertions crossed a minute boundary; rerun on a fresh window.");
console.log("Synthetic test identifier: " + email);
console.log("PASS: HTTP integration suite. Verify local rows and discard isolated database after tests.");

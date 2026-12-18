import { setTimeout as delay } from "node:timers/promises";
// Offline only. Intercept every browser request and replace all provider fetches.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { PGlite } from "@electric-sql/pglite";
import { initialize } from "./fixture-db.mjs";

const site = "https://taskflow-by-narendra.netlify.app";
const db = new PGlite();
await initialize(db);
await db.exec("set role service_role");
Object.assign(process.env, {
  TASKFLOW_SITE_ID: "test-site",
  LEAD_SUBMISSIONS_ENABLED: "true",
  LEAD_RETENTION_READY: "true",
  LEAD_TEST_TOKEN: "",
  TURNSTILE_TEST_MODE: "false",
  LEAD_INTEGRATION_TEST_MODE: "false",
  NEXT_PUBLIC_SITE_URL: site,
  SUPABASE_URL: "https://synthetic.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_fixture",
  TURNSTILE_SECRET_KEY: "fixture-only",
  TURNSTILE_REPLAY_HMAC_SECRET: "ab".repeat(32),
  RATE_LIMIT_HMAC_SECRET: "cd".repeat(32),
});
const ctx = {
  site: { id: "test-site" },
  ip: "192.0.2.5",
  deploy: { context: "production" },
};
const responses = [];
let unavailable = false;
let verificationDelay = 0;
let insertDelay = 0;
let checks = 0;
let databaseRequests = 0;
const rpc = {
  taskflow_redeem_turnstile_token: ["p_token_hash"],
  taskflow_take_submission_slot: ["p_endpoint"],
  taskflow_take_client_submission_slot: ["p_endpoint", "p_client_hash"],
};
const tables = {
  waitlist_subscribers: ["email", "consent_at", "source"],
  contact_inquiries: ["name", "email", "subject", "message", "submission_id"],
};
globalThis.fetch = async (url, options) => {
  const req = new Request(url, options);
  const target = new URL(req.url);
  if (target.hostname === "challenges.cloudflare.com") {
    checks++;
    await delay(verificationDelay, undefined, { signal: req.signal });
    const token = (await req.formData()).get("response");
    return Response.json({
      success: true,
      "error-codes": [],
      hostname: new URL(site).hostname,
      action: token.split("-")[0],
      challenge_ts: new Date().toISOString(),
    });
  }
  assert.equal(target.origin, process.env.SUPABASE_URL);
  databaseRequests++;
  const args = await req.json(),
    name = target.pathname.split("/").pop();
  if (unavailable)
    return Response.json({ code: "unavailable" }, { status: 503 });
  const columns = rpc[name] || tables[name];
  assert.deepEqual(Object.keys(args).sort(), [...columns].sort());
  const values = columns.map((k) => args[k]);
  const placeholders = columns.map((_, i) => "$" + (i + 1)).join(",");
  if (rpc[name]) {
    const res = await db.query(
      "select public." + name + "(" + placeholders + ") as result",
      values,
    );
    return Response.json(res.rows[0].result);
  }
  await delay(insertDelay, undefined, { signal: req.signal });
  try {
    await db.query(
      "insert into public." +
        name +
        "(" +
        columns.join(",") +
        ") values (" +
        placeholders +
        ")",
      values,
    );
    return new Response(null, { status: 201 });
  } catch (error) {
    return Response.json({ code: error.code }, { status: 409 });
  }
};
const { default: handle } =
  await import("../build/fixture/functions/leads.mjs");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage({ serviceWorkers: "block" });
  page.setDefaultTimeout(23000);
  await page.route("**/*", async (route) => {
    const r = route.request(),
      u = new URL(r.url());
    if (u.hostname === "challenges.cloudflare.com")
      return route.fulfill({
        contentType: "application/javascript",
        body: "let n=0; window.turnstile={render(el,o){const id=o.action+'-'+(++n);setTimeout(()=>o.callback(id),30);return id},remove(){}};window.taskflowTurnstileLoaded();",
      });
    if (u.origin !== site) return route.abort();
    if (u.pathname.startsWith("/api/")) {
      const request = new Request(r.url(), {
        method: r.method(),
        headers: r.headers(),
        body: r.postData(),
      });
      const result = await handle(request, ctx);
      responses.push(result.status);
      return route.fulfill({
        status: result.status,
        headers: Object.fromEntries(result.headers),
        body: await result.text(),
      });
    }
    const path = u.pathname.endsWith("/")
      ? u.pathname + "index.html"
      : u.pathname;
    if (!/^\/[a-zA-Z0-9_./-]+$/.test(path) || path.includes(".."))
      return route.abort();
    return route.fulfill({ path: "build/fixture/public" + path });
  });
  await page.goto(site + "/", { waitUntil: "networkidle" });
  const submit = async (id) =>
    page.locator("#" + id + " button[type=submit]").click();
  const status = async (msg) => page.getByText(msg, { exact: true }).waitFor();
  await submit("waitlist");
  await status("Consent is required.");
  assert.equal(responses.length, 0);
  verificationDelay = 6300;
  for (const email of ["Sample@example.invalid", "sample@example.invalid"]) {
    await page.locator("#waitlist-email").fill(email);
    await page.locator("#waitlist input[type=checkbox]").check();
    await submit("waitlist");
    await status("Your request has been received.");
    verificationDelay = 0;
  }
  for (const [field, value] of Object.entries({
    name: "Demo User",
    email: "sample@example.invalid",
    subject: "Example",
    message: "Synthetic browser test",
  }))
    await page.locator("#contact-" + field).fill(value);
  // A stalled provider must stop before the first database operation.
  const before = databaseRequests;
  verificationDelay = 12000;
  await submit("contact");
  await status("Submissions are temporarily unavailable. Please try again later.");
  assert.equal(databaseRequests, before);
  assert.deepEqual(responses, [200, 200, 503]);
  verificationDelay = 0;
  unavailable = true;
  await submit("contact");
  await status(
    "Submissions are temporarily unavailable. Please try again later.",
  );
  unavailable = false;
  // This successful request outlasts the former 13-second browser timeout.
  verificationDelay = 8500;
  insertDelay = 5000;
  await submit("contact");
  await status("Your inquiry has been submitted.");
  assert.deepEqual(responses, [200, 200, 503, 503, 201]);
  assert.equal(checks, 5, "One verification per attempt without retries");
  await db.exec("reset role");
  for (const table in tables)
    assert.deepEqual(
      (await db.query("select email from public." + table)).rows,
      [{ email: "sample@example.invalid" }],
    );
  console.log(
    "Browser to packaged function to embedded PostgreSQL passed. Provider and platform responses simulated.",
  );
} finally {
  await browser.close();
  await db.close();
}

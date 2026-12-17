import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { initialize } from "../scripts/fixture-db.mjs";
import { origin, project, endpoint } from "./boundary.mjs";
import worker from "../build/submission/worker/index.mjs";
const db = new PGlite();
await initialize(db);
await db.exec("set role service_role");
const env = {
  SUPABASE_URL: project,
  TASKFLOW_DB_KEY: "sb_secret_fixture",
  TASKFLOW_RELAY_KEY: "a".repeat(64),
  TURNSTILE_REPLAY_HMAC_SECRET: "b".repeat(64),
  TASKFLOW_PRODUCTION_TURNSTILE_SECRET: "fixture",
  LEAD_RETENTION_READY: "true",
  TASKFLOW_SUBMIT_ENABLED: "true",
};
let submit;
globalThis.Deno = {
  env: { get: (k) => env[k] },
  serve: (f) => {
    submit = f;
  },
};
const code = readFileSync("build/submission/supabase/index.mjs", "utf8");
assert(!code.includes("process.env"));
writeFileSync(
  "build/submission/offline.mjs",
  code.replace(/npm:@supabase\/supabase-js@[\d.]+/, "@supabase/supabase-js"),
);
await import("../build/submission/offline.mjs");
const base = "https://taskflow-submit.fixture.workers.dev";
const ctx = {
  TASKFLOW_RELAY_KEY: env.TASKFLOW_RELAY_KEY,
  TASKFLOW_RELAY_ORIGIN: base,
  SUBMISSION_LIMIT: { limit: async () => ({ success: true }) },
};
const lead = {
  email: "demo@example.invalid",
  consent: true,
  turnstileToken: "first",
};
const contact = {
  email: lead.email,
  name: "Demo User",
  subject: "TaskFlow",
  message: "Synthetic message",
  turnstileToken: "second",
};
let calls = 0,
  checks = 0,
  saved,
  problem;
const queries = {
  "rpc/taskflow_redeem_turnstile_token": [
    "select taskflow_redeem_turnstile_token($1) as result",
    "p_token_hash",
  ],
  "rpc/taskflow_take_client_submission_slot": [
    "select taskflow_take_client_submission_slot($1,$2) as result",
    "p_endpoint",
    "p_client_hash",
  ],
  "rpc/taskflow_take_submission_slot": [
    "select taskflow_take_submission_slot($1) as result",
    "p_endpoint",
  ],
  waitlist_subscribers: [
    "insert into waitlist_subscribers(email,consent_at,source) values($1,$2,$3)",
    "email",
    "consent_at",
    "source",
  ],
  contact_inquiries: [
    "insert into contact_inquiries(name,email,subject,message) values($1,$2,$3,$4)",
    "name",
    "email",
    "subject",
    "message",
  ],
};
globalThis.fetch = async (url, opt) => {
  try {
    const req = new Request(url, opt);
    if (req.url === endpoint) {
      saved = req.clone();
      assert(!req.headers.has("x-forwarded-for"));
      assert(!req.headers.has("authorization"));
      return submit(req);
    }
    if (
      req.url === "https://challenges.cloudflare.com/turnstile/v0/siteverify"
    ) {
      checks++;
      const data = await req.formData();
      assert.equal(data.get("secret"), "fixture");
      const token = data.get("response");
      if (token === "outage") return new Response(null, { status: 503 });
      return Response.json({
        success: true,
        "error-codes": [],
        hostname:
          token === "wrong" ? "other.invalid" : new URL(origin).hostname,
        action: token.startsWith("second") ? "contact" : "waitlist",
        challenge_ts: new Date().toISOString(),
      });
    }
    assert(req.url.startsWith(project + "/rest/v1/"));
    assert.equal(req.headers.get("apikey"), env.TASKFLOW_DB_KEY);
    const path = new URL(req.url).pathname.slice("/rest/v1/".length);
    const [sql, ...fields] = queries[path];
    const values = await req.json();
    assert.deepEqual(Object.keys(values).sort(), fields.slice().sort());
    calls++;
    try {
      const { rows } = await db.query(
        sql,
        fields.map((k) => values[k]),
      );
      return rows.length
        ? Response.json(rows[0].result)
        : new Response(null, { status: 201 });
    } catch (e) {
      if (e.code === "23505")
        return Response.json({ code: e.code }, { status: 409 });
      throw e;
    }
  } catch (e) {
    problem = e;
    throw e;
  }
};
async function run(body, status, action = "waitlist", context = ctx) {
  const req = new Request(base + "/api/" + action, {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
      "cf-connecting-ip": context.ip ?? "192.0.2.1",
      "x-forwarded-for": "192.0.2." + checks,
      "x-visitor": "f".repeat(64),
    },
    body: JSON.stringify(body),
  });
  const result = await worker.fetch(req, context);
  if (problem) throw problem;
  assert.equal(
    result.status,
    status,
    JSON.stringify([
      action,
      body.turnstileToken,
      status,
      result.status,
      checks,
      calls,
    ]),
  );
  assert.equal((await result.json()).success, status < 300);
}
await run(lead, 503);
ctx.TASKFLOW_RELAY_ENABLED = "true";
await run(lead, 503, "waitlist", { ...ctx, ip: "" });
await run(lead, 403, "waitlist", {
  ...ctx,
  TASKFLOW_RELAY_ORIGIN: "https://other.invalid",
});
await run(lead, 429, "waitlist", {
  ...ctx,
  SUBMISSION_LIMIT: { limit: async () => ({ success: false }) },
});
const preflight = await worker.fetch(
  new Request(base + "/api/contact", {
    method: "OPTIONS",
    headers: { origin },
  }),
  ctx,
);
assert.equal(preflight.status, 204);
assert.equal(preflight.headers.get("access-control-allow-origin"), origin);
env.TASKFLOW_SUBMIT_ENABLED = "false";
await run(lead, 503);
env.TASKFLOW_SUBMIT_ENABLED = "true";
await run({ ...lead, consent: false }, 400);
await run({ ...contact, website: "spam" }, 400, "contact");
await run({ ...lead, verified: true }, 400);
assert.equal(checks, 0);
await run({ ...lead, turnstileToken: "wrong" }, 400);
await run({ ...lead, turnstileToken: "second" }, 400);
await run({ ...lead, turnstileToken: "outage" }, 503);
assert.equal(calls, 0);
await run(lead, 200);
const tampered = new Request(saved, {
  body: JSON.stringify({ ...lead, email: "different@example.invalid" }),
});
assert.equal((await submit(tampered)).status, 403);
assert.equal(calls, 4);
await run(lead, 400);
await run({ ...lead, turnstileToken: "another" }, 200);
await run(contact, 201, "contact");
await run({ ...contact, turnstileToken: "second-2" }, 201, "contact");
await run({ ...contact, turnstileToken: "second-3" }, 429, "contact");
await db.exec("reset role");
for (const [table, n] of [
  ["contact_inquiries", 2],
  ["waitlist_subscribers", 1],
]) {
  assert.equal(
    (await db.query("select count(*)::int as n from " + table)).rows[0].n,
    n,
  );
}
await db.close();
console.log(
  "Both routes passed offline with real PostgreSQL constraints, redemption and limits.",
);

import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { initialize } from "../scripts/fixture-db.mjs";
const staging = process.argv.includes("--staging");
const out = staging ? "build/submission-staging" : "build/submission";
const { origin, project, endpoint, secretName } = await import(
  staging ? "./staging.mjs" : "./production.mjs"
);
const { default: worker } = await import("../" + out + "/worker/index.mjs");
const db = new PGlite();
await initialize(db);
await db.exec("set role service_role");
const env = {
  SUPABASE_URL: project,
  TASKFLOW_DB_KEY: "sb_secret_fixture",
  TASKFLOW_RELAY_KEY: "a".repeat(64),
  TURNSTILE_REPLAY_HMAC_SECRET: "b".repeat(64),
  [secretName]: "fixture",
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
const code = readFileSync(out + "/supabase/index.mjs", "utf8");
assert(!code.includes("process.env"));
writeFileSync(
  out + "/offline.mjs",
  code.replace(/npm:zod@[\d.]+/, "zod").replace(/npm:@supabase\/supabase-js@[\d.]+/, "@supabase/supabase-js"),
);
await import("../" + out + "/offline.mjs");
const base = staging
  ? "https://taskflow-submit-staging.fixture.workers.dev"
  : "https://taskflow-submit.fixture.workers.dev";
const ctx = {
  TASKFLOW_RELAY_KEY: env.TASKFLOW_RELAY_KEY,
  TASKFLOW_RELAY_ORIGIN: base,
  SUBMISSION_LIMIT: { limit: async () => ({ success: true }) },
};
let calls = 0,
  checks = 0,
  saved,
  problem;
export const faults = { database: false, provider: false };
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
    "insert into contact_inquiries(name,email,subject,message,submission_id) values($1,$2,$3,$4,$5)",
    "name",
    "email",
    "subject",
    "message",
    "submission_id",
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
      if (faults.provider || token === "outage")
        return new Response(null, { status: 503 });
      return Response.json({
        success: true,
        "error-codes": [],
        hostname:
          token === "wrong" ? "other.invalid" : new URL(origin).hostname,
        action:
          token.startsWith("second") || token.startsWith("contact-")
            ? "contact"
            : "waitlist",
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
    if (faults.database)
      return Response.json({ code: "offline" }, { status: 503 });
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
        return Response.json({ code: e.code, message: e.message }, { status: 409 });
      throw e;
    }
  } catch (e) {
    problem = e;
    throw e;
  }
};
export {
  db,
  env,
  ctx,
  base,
  worker,
  calls,
  checks,
  saved,
  problem,
  submit,
  origin,
};

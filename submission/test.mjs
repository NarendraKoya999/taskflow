import assert from "node:assert/strict";
import {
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
} from "./offline.mjs";
const lead = {
  email: "demo@example.invalid",
  consent: true,
  turnstileToken: "first",
};
const contact = {
  submissionId: crypto.randomUUID(),
  email: lead.email,
  name: "Demo User",
  subject: "TaskFlow",
  message: "Synthetic message",
  turnstileToken: "second",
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
await run({ ...contact, submissionId: crypto.randomUUID(), turnstileToken: "second-2" }, 201, "contact");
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

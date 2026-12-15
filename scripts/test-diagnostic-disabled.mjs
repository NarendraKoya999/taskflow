// Local-only smoke test against a separately started, credential-free next start.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

const base = "http://127.0.0.1:3100";
const challenge = randomBytes(32).toString("hex");
const token = randomBytes(32).toString("hex");
const checks = [];
async function check(name, path, status, init = {}, expectedBody) {
  const response = await fetch(base + path, {
    ...init, redirect: "manual", signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, status, name + ": HTTP status");
  if (path.startsWith("/api/")) {
    assert.match(response.headers.get("cache-control") ?? "", /(?:^|,\s*)no-store(?:,|$)/i);
    if (expectedBody !== undefined) assert.deepEqual(await response.json(), expectedBody);
    else await response.arrayBuffer();
    assert.equal(response.headers.has("access-control-allow-origin"), false);
  } else {
    const html = await response.text();
    assert.ok(html.includes(expectedBody), name + ": expected page content");
  }
  checks.push(name);
  console.log("PASS " + name);
}
const post = body => ({
  method: "POST", headers: { "content-type": "application/json", origin: base,
    "x-taskflow-diagnostic-token": token, "x-taskflow-test-token": token },
  body: JSON.stringify(body),
});
const diagnostic = "/api/internal/client-context-check";
await check("landing page", "/", 200, {}, "Less chaos");
await check("privacy page", "/privacy", 200, {}, "Preview privacy notice");
await check("disabled diagnostic POST", diagnostic, 404, post({ challenge }), { ok: false });
await check("disabled diagnostic unauthenticated POST", diagnostic, 404, { method: "POST" }, { ok: false });
for (const method of ["GET", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"]) {
  await check("diagnostic " + method, diagnostic, 404, { method }, method === "HEAD" ? undefined : { ok: false });
}
const disabled = { success: false, message: "Submissions are temporarily unavailable." };
await check("waitlist disabled", "/api/waitlist", 503,
  post({ email: "smoke@example.invalid", consent: true, turnstileToken: "synthetic" }), disabled);
await check("contact disabled", "/api/contact", 503,
  post({ name: "Smoke Test", email: "smoke@example.invalid", subject: "Test only",
    message: "Synthetic test message", turnstileToken: "synthetic" }), disabled);
console.log("All " + checks.length + " local HTTP smoke checks passed.");

// All browser traffic is intercepted. The server fixture also replaces fetch.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import {
  db,
  ctx,
  base,
  worker,
  calls,
  checks,
  problem,
  origin,
  faults,
} from "./offline.mjs";

ctx.TASKFLOW_RELAY_ENABLED = "true";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const responses = [],
  errors = [];
try {
  const page = await browser.newPage({ serviceWorkers: "block" });
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", async (route) => {
    const r = route.request(),
      url = new URL(r.url());
    if (
      url.origin === "https://challenges.cloudflare.com" &&
      r.resourceType() === "script"
    ) {
      return route.fulfill({
        contentType: "application/javascript",
        body: "let n=0;window.turnstile={render(el,o){const id=o.action+'-'+(++n);setTimeout(()=>o.callback(id),30);return id},remove(){}};window.taskflowTurnstileLoaded();",
      });
    }
    if (
      url.origin === base &&
      ["/api/waitlist", "/api/contact"].includes(url.pathname)
    ) {
      const req = new Request(r.url(), {
        method: r.method(),
        headers: { ...r.headers(), "cf-connecting-ip": "192.0.2.10" },
        body: r.postData(),
      });
      const result = await worker.fetch(req, ctx);
      if (r.method() === "POST") responses.push([url.pathname, result.status]);
      return route.fulfill({
        status: result.status,
        headers: Object.fromEntries(result.headers),
        body: await result.text(),
      });
    }
    if (
      url.origin === origin &&
      r.method() === "HEAD" &&
      ["/", "/privacy/"].includes(url.pathname)
    )
      return route.fulfill({ status: 200, contentType: "text/html", body: "" });
    if (
      url.origin !== origin ||
      r.method() !== "GET" ||
      !/^\/[a-zA-Z0-9_./-]*$/.test(url.pathname) ||
      url.pathname.includes("..")
    ) {
      errors.push(
        "Unexpected request " +
          r.method() +
          " " +
          url.origin +
          url.pathname +
          " " +
          r.resourceType(),
      );
      return route.abort();
    }
    return route.fulfill({
      path:
        "build/worker-fixture/public" +
        url.pathname +
        (url.pathname.endsWith("/") ? "index.html" : ""),
    });
  });
  await page.goto(origin + "/", { waitUntil: "networkidle" });
  const click = (id) => page.locator("#" + id + " button[type=submit]").click();
  const status = (msg) => page.getByText(msg, { exact: true }).waitFor();
  const send = async (id, expected, msg) => {
    const count = responses.length;
    const pending = page.waitForResponse(
      (r) => r.url() === base + "/api/" + id && r.request().method() === "POST",
    );
    await click(id);
    assert.equal((await pending).status(), expected);
    if (problem) throw problem;
    await status(msg);
    assert.equal(responses.length, count + 1);
  };
  await click("waitlist");
  await status("Consent is required.");
  assert.equal(responses.length, 0);
  const email = "sample@example.invalid";
  for (const value of ["Sample@example.invalid", email]) {
    await page.locator("#waitlist-email").fill(value);
    await page.locator("#waitlist input[type=checkbox]").check();
    await send("waitlist", 200, "Your request has been received.");
  }
  const inquiry = {
    name: "Demo User",
    email,
    subject: "Example",
    message: "Synthetic browser test",
  };
  for (const [field, value] of Object.entries(inquiry))
    await page.locator("#contact-" + field).fill(value);
  const unavailable =
    "Submissions are temporarily unavailable. Please try again later.";
  const before = calls;
  faults.provider = true;
  await send("contact", 503, unavailable);
  faults.provider = false;
  assert.equal(calls, before);
  faults.database = true;
  await send("contact", 503, unavailable);
  faults.database = false;
  ctx.SUBMISSION_LIMIT.limit = async () => ({ success: false });
  await send(
    "contact",
    429,
    "Too many requests. Please try again in a minute.",
  );
  ctx.SUBMISSION_LIMIT.limit = async () => ({ success: true });
  await send("contact", 201, "Your inquiry has been submitted.");
  assert.equal(checks, 5);
  assert.equal(responses.length, 6);
  assert.deepEqual(errors, []);
  await db.exec("reset role");
  assert.deepEqual(
    (await db.query("select email from waitlist_subscribers")).rows,
    [{ email }],
  );
  assert.deepEqual(
    (await db.query("select name,email,subject,message from contact_inquiries"))
      .rows,
    [inquiry],
  );
  console.log(
    "Chromium passed. Local Worker, submission handler and PostgreSQL.",
    responses,
  );
} catch (error) {
  console.error({ responses, errors, checks, calls });
  throw problem || error;
} finally {
  await browser.close();
  await db.close();
}

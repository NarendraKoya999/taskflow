import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import {
  worker,
  ctx,
  origin,
  base,
  db,
  checks,
  problem,
  env,
} from "./offline.mjs";
import { fixtures } from "./staging.mjs";
assert(process.argv.includes("--staging"));
const root = "build/submission-staging/";
for (const file of [
  "worker/index.mjs",
  "supabase/index.mjs",
  "public/check.js",
  "public/index.html",
  "public/_headers",
  "worker/wrangler.json",
])
  assert.doesNotMatch(
    readFileSync(root + file, "utf8"),
    /kdqirzeoadjfyairdous|taskflow-by-narendra|TASKFLOW_PRODUCTION|0x4AAAAAAG0B6240KOYkmanK/,
  );
assert.equal(
  JSON.parse(readFileSync(root + "worker/wrangler.json")).vars
    .TASKFLOW_RELAY_ENABLED,
  "false",
);
assert.deepEqual(
  JSON.parse(readFileSync(root + "worker/wrangler.json")).compatibility_flags,
  ["nodejs_compat", "fetch_redirect_error"],
);
const req = (values = {}, site = origin) =>
  new Request(base + "/api/waitlist", {
    method: "POST",
    headers: {
      origin: site,
      "cf-connecting-ip": "192.0.2.4",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      ...fixtures.waitlist,
      turnstileToken: "waitlist-1",
      ...values,
    }),
  });
assert.equal((await worker.fetch(req(), ctx)).status, 503);
ctx.TASKFLOW_RELAY_ENABLED = "true";
assert.equal(
  (await worker.fetch(req({}, "https://taskflow-by-narendra.netlify.app"), ctx))
    .status,
  403,
);
assert.equal(
  (await worker.fetch(req({ email: "other@example.invalid" }), ctx)).status,
  400,
);
assert.equal(
  (await worker.fetch(req({ extra: "unexpected" }), ctx)).status,
  400,
);
const project = env.SUPABASE_URL;
env.SUPABASE_URL = "https://incorrect.invalid";
assert.equal((await worker.fetch(req(), ctx)).status, 503);
env.SUPABASE_URL = project;
assert.equal(checks, 0);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage({ serviceWorkers: "block" });
  page.setDefaultTimeout(6500);
  const csp = readFileSync(root + "public/_headers", "utf8")
    .split("Content-Security-Policy: ")[1]
    .split("\n")[0];
  await page.route("**/*", async (route) => {
    const r = route.request(),
      url = new URL(r.url());
    if (url.origin === origin && url.pathname === "/")
      return route.fulfill({
        path: root + "public/index.html",
        headers: { "Content-Security-Policy": csp },
      });
    if (url.origin === origin && url.pathname === "/check.js")
      return route.fulfill({ path: root + "public/check.js" });
    if (
      url.origin === "https://challenges.cloudflare.com" &&
      r.resourceType() === "script"
    )
      return route.fulfill({
        contentType: "application/javascript",
        body: "window.turnstile={render(el,o){o.callback(o.action+'-fixture')}}",
      });
    if (url.origin !== base) return route.abort();
    const result = await worker.fetch(
      new Request(r.url(), {
        method: r.method(),
        headers: { ...r.headers(), "cf-connecting-ip": "192.0.2.5" },
        body: r.postData(),
      }),
      ctx,
    );
    return route.fulfill({
      status: result.status,
      headers: Object.fromEntries(result.headers),
      body: await result.text(),
    });
  });
  for (const action of ["waitlist", "contact"]) {
    await page.goto(origin + "/");
    await page.getByRole("button", { name: "Test " + action }).click();
    await page
      .getByText("Accepted " + action + ". Refresh before the next test.", {
        exact: true,
      })
      .waitFor();
  }
  if (problem) throw problem;
  assert.equal(checks, 2);
  await db.exec("reset role");
  for (const table of ["waitlist_subscribers", "contact_inquiries"])
    assert.deepEqual((await db.query("select email from " + table)).rows, [
      { email: fixtures.waitlist.email },
    ]);
  console.log(
    "Staging isolation, closed switches, fictional data guard and both Chromium flows passed locally.",
  );
} finally {
  await browser.close();
  await db.close();
}

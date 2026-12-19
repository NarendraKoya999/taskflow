// Public GETs only. Never send form data or production credentials.
import assert from "node:assert/strict";
const base = "https://taskflow-by-narendra.netlify.app";
const mode = process.env.TASKFLOW_MONITOR_MODE || "preview";
assert.ok(["preview", "live"].includes(mode), "Unknown monitor mode");
const live = process.argv.includes("--expect-live") || mode === "live";
const offline = process.argv.includes("--offline");
const root = live ? "build/worker-fixture/public" : "build/release/public";
if (!offline) for (const [path, status, marker] of [
  ["/", 200, "TaskFlow"],
  ["/privacy/", 200, "privacy"],
  ["/monitor-missing/", 404, "Page not found"],
]) {
  const result = await fetch(base + path, {
    signal: AbortSignal.timeout(30000),
    redirect: "error",
  });
  assert.equal(result.status, status, path);
  const body = await result.text();
  assert.ok(body.includes(marker), path);
  if (path === "/") {
    assert.ok(body.includes('id="kanban-title"'));
    // Server HTML always disables both forms until hydration.
    for (const endpoint of ["waitlist", "contact"]) {
      const form = body.split("<form ").find(s =>
        s.split(">")[0].includes('action="/api/' + endpoint + '"'),
      )?.split("</form>")[0];
      assert.ok(form, "Missing " + endpoint);
      assert.match(form, /<fieldset[^>]* disabled/);
      assert.ok(form.includes(live ? "Loading form..." : "Coming soon"),
        "Unexpected initial " + endpoint + " state");
    }
  }
  console.log(path, status, "passed");
}

// Keep the preview check usable without dependencies on operator machines.
if (offline || live || process.argv.includes("--browser")) {
  const { chromium, expect } = await import("@playwright/test");
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  try {
    const page = await browser.newPage({ serviceWorkers: "block" });
    await page.route("**/*", route => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() === "GET" && url.origin === base &&
          (url.pathname === "/" || url.pathname.startsWith("/_next/static/")))
        return offline
          ? route.fulfill({ path: root + (url.pathname === "/" ? "/index.html" : url.pathname) })
          : route.continue();
      return route.abort();
    });
    await page.goto(base, { waitUntil: "load" });
    for (const [name, label] of [["waitlist", "Join waitlist"], ["contact", "Send message"]]) {
      const form = page.locator('form[action="/api/' + name + '"]');
      const button = form.locator('button[type="submit"]');
      await expect(button).toHaveText(live ? label : "Coming soon", { timeout: 15000 });
      await expect(form.locator("fieldset")).toHaveJSProperty("disabled", !live);
      await expect(form.locator('input[type="email"]')).toBeEnabled({ enabled: live });
      // A challenge has not been completed. Submissions must remain blocked.
      await expect(button).toBeDisabled();
      console.log(name, live ? "live" : "preview", "browser check passed");
    }
  } finally {
    await browser.close();
  }
}

import { createServer } from "node:http";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const root = "build/release/public";
assert.equal(readdirSync("build/release/functions").length, 0);
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (
    !/^\/[A-Za-z0-9_./-]*$/.test(path) ||
    path.includes("..") ||
    req.method !== "GET"
  ) {
    res.writeHead(405).end();
    return;
  }
  const file = root + (path.endsWith("/") ? path + "index.html" : path);
  const mime = {
    js: "application/javascript",
    css: "text/css",
    html: "text/html",
    svg: "image/svg+xml",
    woff2: "font/woff2",
    txt: "text/plain",
    xml: "application/xml",
  };
  if (!existsSync(file)) {
    res
      .writeHead(404, { "Content-Type": "text/html" })
      .end(readFileSync(root + "/404.html"));
    return;
  }
  try {
    res
      .writeHead(200, {
        "Content-Type":
          mime[file.split(".").pop()] || "application/octet-stream",
      })
      .end(readFileSync(file));
  } catch {
    res.end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const baseURL = "http://127.0.0.1:" + server.address().port;
try {
  const engines = { chromium, firefox, webkit };
  for (const name of process.argv.length > 2
    ? process.argv.slice(2)
    : Object.keys(engines)) {
    const browser = await engines[name].launch(
      name === "chromium" && process.env.CHROMIUM_PATH
        ? { executablePath: process.env.CHROMIUM_PATH }
        : {},
    );
    try {
      for (const width of [320, 768, 1440]) {
        const context = await browser.newContext({
          baseURL,
          viewport: { width, height: 900 },
          reducedMotion: "reduce",
        });
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        page.on("request", (r) => {
          if (r.method() === "POST" || !r.url().startsWith(baseURL + "/"))
            errors.push("unexpected request");
        });
        page.setDefaultTimeout(8000);
        await page.goto("/", { waitUntil: "networkidle" });
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        for (const id of ["contact", "waitlist"])
          assert.ok(
            await page.locator("#" + id + " button[type=submit]").isDisabled(),
          );
        if (width < 768) await page.locator("header summary").press("Enter");
        await page.locator('header a:visible[href="#demo"]').press("Enter");
        await page.waitForURL("**/#demo");
        await page.locator("#kanban-title").fill("Review task");
        await page.locator("#kanban-title").press("Enter");
        const task = page.locator("li").filter({ hasText: "Review task" });
        await task.locator("select").selectOption("done");
        await page
          .locator('#kanban-progress[value="43"]')
          .waitFor({ state: "attached" });
        assert.ok(await task.locator("select").evaluate(el => document.activeElement === el));
        await task.getByRole("button").press("Enter");
        await task.waitFor({ state: "detached" });
        await page.getByText("Reset board", { exact: true }).click();
        await page.getByRole("radio", { name: /Yearly/ }).check();
        assert.match(await page.locator("#pricing").innerText(), /\$9\.6/);
        for (const el of await page.locator("#faq details").all()) {
          await el.locator("summary").press("Enter");
          assert.notEqual(await el.getAttribute("open"), null);
          await el.locator("summary").press("Space");
          assert.equal(await el.getAttribute("open"), null);
        }
        if (width === 320) {
          const result = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
            .analyze();
          assert.deepEqual(
            result.violations.map((v) => v.id),
            [],
          );
          await page.emulateMedia({ colorScheme: "dark" });
          await page.evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => resolve(true)),
                ),
              ),
          );
          const dark = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
            .analyze();
          assert.deepEqual(
            dark.violations.flatMap((v) =>
              v.nodes.map((n) => [v.id, n.target, n.failureSummary]),
            ),
            [],
          );
        }
        await page.locator('footer a[href="/privacy/"]').click();
        await page
          .getByRole("heading", { name: "Preview privacy notice" })
          .waitFor();
        assert.equal((await page.goto("/missing/")).status(), 404);
        await page.getByText("Open the demo").click();
        await page.waitForURL("**/#demo");
        assert.deepEqual(errors, []);
        await context.close();
        console.log(name, width, "passed");
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  server.close();
}

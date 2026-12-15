import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  for (const width of [320, 768, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, baseURL: "http://127.0.0.1:3198" });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto("/", { waitUntil: "networkidle" });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.deepEqual(await page.locator('a[href^="#"]').evaluateAll(links =>
      links.filter(link => !document.getElementById(link.hash.slice(1))).map(link => link.hash)), []);
    for (const id of ["waitlist", "contact"]) {
      assert.ok(await page.locator("#" + id + " input[type=email]").isDisabled());
      const response = await context.request.post("/api/" + id, { data: {} });
      assert.equal(response.status(), 503);
      assert.equal(response.headers()["cache-control"], "no-store");
    }
    if (width < 768) await page.locator("summary").first().click();
    await page.locator("header a:visible[href='#demo']").click();
    await page.waitForURL("**/#demo");
    await page.locator("#kanban-title").fill("Check preview");
    await page.getByRole("button", { name: "Add task" }).click();
    const task = page.locator("li").filter({hasText:"Check preview"});
    await task.locator("select").selectOption("done");
    assert.equal(await task.locator("select").inputValue(), "done");
    await task.getByRole("button").click();
    assert.equal(await task.count(), 0);
    await page.getByText("Reset board", {exact:true}).click();
    for (const path of ["/", "/privacy", "/missing-preview-page"]) {
      const response = await page.goto(path, {waitUntil:"networkidle"});
      assert.equal(response.status(), path.startsWith("/missing") ? 404 : 200);
      const {violations} = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]).analyze();
      assert.deepEqual(violations.map(v => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]), []);
    }
    await page.getByText("Open the demo").click();
    await page.waitForURL("**/#demo");
    assert.deepEqual(errors, []);
    await context.close();
    console.log("Preview passed at " + width + "px");
  }
} finally {
  await browser.close();
}

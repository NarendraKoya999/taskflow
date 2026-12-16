// Public GETs only. Never send form data or production credentials.
import assert from "node:assert/strict";
const base = "https://taskflow-by-narendra.netlify.app";
const live = process.argv.includes("--expect-live");
for (const [path, status, marker] of [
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
    for (const endpoint of ["waitlist", "contact"]) {
      const form = body
        .split("<form ")
        .find((s) =>
          s.split(">")[0].includes('action="/api/' + endpoint + '"'),
        );
      assert.ok(form, "Missing " + endpoint);
      assert.equal(
        /<fieldset[^>]* disabled/.test(form.split("</form>")[0]),
        !live,
        "Unexpected " + endpoint + " state",
      );
    }
  }
  console.log(path, status, "passed");
}

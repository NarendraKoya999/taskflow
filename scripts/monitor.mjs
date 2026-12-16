// Manual public preview check. No credentials, writes, or form submissions.
import assert from 'node:assert/strict';
const site = 'https://taskflow-by-narendra.netlify.app';
for (const [path, expected, marker] of [
  ['/', 200, 'id="kanban-title"'],
  ['/privacy/', 200, 'Preview privacy notice'],
  ['/monitor-missing/', 404, 'Page not found'],
]) {
  const response = await fetch(site + path, {redirect:'error',signal:AbortSignal.timeout(30000)});
  assert.equal(response.status, expected, path);
  const html = await response.text();
  assert.ok(html.includes(marker), path);
  if (path === '/') {
    const forms = [...html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)];
    for (const name of ['waitlist','contact']) {
      const matches = forms.filter(([,attrs]) => attrs.includes('action="/api/'+name+'"'));
      assert.equal(matches.length,1,name);
      assert.match(matches[0][2], /<fieldset\b[^>]*\sdisabled(?:\s|=|>)/i, name+' must remain disabled');
    }
  }
  console.log(path,expected,'passed');
}

// Operator-only compatibility harness. No network activity without explicit approval.
import https from "node:https";
import { randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";

const DIAG = "/api/internal/client-context-check";
const HEX = /^[a-f0-9]{64}$/;
const LIMIT = 113;
const TIMEOUT = 5000;
const MAX_RESPONSE = 1024 * 1024;
const MODE_LIMITS = { disabled: 12, active: 40, expired: 3 };
const fail = () => new Error("Hosted verification stopped; inspect sanitized results.");
const isHex = value => typeof value === "string" && value.length === 64 && HEX.test(value);
export function approvedOrigin(value) {
  if (typeof value !== "string" || !/^https:\/\/taskflow-compat(?:-[a-z0-9]+)*\.netlify\.app$/.test(value)
      || value.length > 100 || new URL(value).origin !== value) throw fail();
  return value;
}
export function config(env, mode, now = Date.now()) {
  if (!["disabled", "active", "expired"].includes(mode) ||
      env.TASKFLOW_HOSTED_TEST_APPROVED !== "true") throw fail();
  const origin = approvedOrigin(env.TASKFLOW_HOSTED_TEST_ORIGIN);
  if (env.TASKFLOW_HOSTED_TEST_CONFIRM_ORIGIN !== origin) throw fail();
  const token = env.TASKFLOW_HOSTED_TEST_TOKEN;
  const deadline = env.TASKFLOW_HOSTED_TEST_EXPIRES_AT;
  if (mode === "disabled") {
    if (token || deadline) throw fail();
    return { mode, origin };
  }
  if (!isHex(token) || typeof deadline !== "string" || deadline.length !== 24) throw fail();
  const expires = Date.parse(deadline);
  if (!Number.isFinite(expires) || new Date(expires).toISOString() !== deadline) throw fail();
  if (mode === "active" && !(expires > now && expires - now <= 1800000)) throw fail();
  if (mode === "expired" && !(expires <= now && now - expires <= 300000)) throw fail();
  return { mode, origin, token, expires };
}

// Native HTTPS: one request, no redirect following, no pooling, no retries.
// A wall-clock deadline includes DNS, TLS, headers and body. Limit raw bytes.
export function transport(url, { method, headers, body }, timeout = TIMEOUT) {
  return new Promise((resolve, reject) => {
    let req, timer, settled = false;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) { req?.destroy(); reject(fail()); }
      else resolve(result);
    };
    try {
      req = https.request(url, { method, headers, agent: false, rejectUnauthorized: true }, res => {
        let size = 0;
        const chunks = [];
        res.on("error", () => finish(true));
        res.on("aborted", () => finish(true));
        res.on("data", chunk => {
          size += chunk.length;
          if (size > MAX_RESPONSE) { res.destroy(); finish(true); }
          else chunks.push(chunk);
        });
        res.on("end", () => finish(false, {
          status: res.statusCode, headers: res.headers,
          body: Buffer.concat(chunks).toString("utf8"),
        }));
      });
      req.on("error", () => finish(true));
      timer = setTimeout(() => finish(true), timeout);
      req.end(body);
    } catch { finish(true); }
  });
}

export function createHarness(cfg, send = transport, report = () => {}, clock = Date.now) {
  const origin = approvedOrigin(cfg.origin);
  let requests = 0, running = 0, stopped = false;
  if (!Object.hasOwn(MODE_LIMITS, cfg.mode)) throw fail();
  function checkTime() {
    const now = clock();
    if (cfg.mode === "active" && !(cfg.expires > now && cfg.expires - now <= 1800000)) throw fail();
    if (cfg.mode === "expired" && !(cfg.expires <= now && now - cfg.expires <= 300000)) throw fail();
  }
  async function check(label, path, status, opts = {}, expected) {
    // Labels are internal constants; never include arbitrary network data.
    if (stopped || requests >= Math.min(LIMIT, MODE_LIMITS[cfg.mode]) || running >= 4) throw fail();
    if (!["/", "/privacy", DIAG, "/api/waitlist", "/api/contact"].includes(path)) throw fail();
    checkTime();
    requests++; running++;
    try {
      const response = await send(new URL(path, origin), {
        method: opts.method ?? "GET",
        headers: { "accept-encoding": "identity", ...opts.headers },
        body: opts.body,
      });
      if (stopped || response.status !== status) throw fail();
      checkTime();
      let value;
      if (path.startsWith("/api/")) {
        if (!/(?:^|,\s*)no-store(?:,|$)/i.test(response.headers["cache-control"] ?? "") ||
            response.headers["access-control-allow-origin"] !== undefined) throw fail();
        if (opts.method !== "HEAD") {
          value = JSON.parse(response.body);
          if (status === 200) {
            if (Object.keys(value).sort().join(",") !== "family,fingerprint,ok" ||
                value.ok !== true || ![4,6].includes(value.family) || !isHex(value.fingerprint)) throw fail();
          } else if (path === DIAG) {
            if (JSON.stringify(value) !== '{"ok":false}') throw fail();
          } else if (value.success !== false || value.message !== "Submissions are temporarily unavailable." ||
                     Object.keys(value).length !== 2) throw fail();
        } else if (response.body !== "") throw fail();
      } else if (!response.body.includes(expected)) throw fail();
      report({ check: label, status, passed: true });
      return value;
    } catch {
      stopped = true;
      report({ check: label, passed: false });
      throw fail();
    } finally { running--; }
  }
  function compare(label, condition) {
    report({ check: label, passed: Boolean(condition) });
    if (!condition) { stopped = true; throw fail(); }
  }
  const post = (body, headers = {}) => ({
    method: "POST", body,
    headers: { origin, "content-type": "application/json", ...headers },
  });
  const challenge = () => randomBytes(32).toString("hex"); // non-secret comparison nonce
  const authorized = (nonce, headers = {}) => post(JSON.stringify({ challenge: nonce }), {
    "x-taskflow-diagnostic-token": cfg.token, ...headers,
  });
  async function leads() {
    // Intentionally invalid payloads: no valid lead data or real identity.
    for (const path of ["/api/waitlist", "/api/contact"])
      await check(path === "/api/waitlist" ? "waitlist disabled" : "contact disabled",
        path, 503, post("{}"));
  }
  async function run() {
    if (cfg.mode === "disabled") {
      await check("landing", "/", 200, {}, "Less chaos");
      await check("privacy", "/privacy", 200, {}, "Preview privacy notice");
      await check("disabled POST synthetic auth", DIAG, 404,
        post(JSON.stringify({ challenge: challenge() }), { "x-taskflow-diagnostic-token": "00".repeat(32) }));
      await check("disabled POST no auth", DIAG, 404, { method: "POST" });
      for (const method of ["GET","PUT","PATCH","DELETE","OPTIONS","HEAD"])
        await check("disabled " + method, DIAG, 404, { method });
      await leads();
    } else if (cfg.mode === "expired") {
      await check("expired authenticated POST", DIAG, 404, authorized(challenge()));
      await leads();
    } else if (cfg.mode === "active") {
      await leads();
      const nonce = challenge();
      const baseline = await check("baseline", DIAG, 200, authorized(nonce));
      const same = v => v.family === baseline.family && v.fingerprint === baseline.fingerprint;
      compare("repeat equality", same(await check("repeat", DIAG, 200, authorized(nonce))));
      const other = await check("different challenge", DIAG, 200, authorized(challenge()));
      compare("challenge separation", other.family === baseline.family && other.fingerprint !== baseline.fingerprint);
      await check("missing auth", DIAG, 403, post(JSON.stringify({challenge: nonce})));
      const wrong = cfg.token === "00".repeat(32) ? "11".repeat(32) : "00".repeat(32);
      await check("wrong auth", DIAG, 403, authorized(nonce, {"x-taskflow-diagnostic-token": wrong}));
      await check("duplicate auth", DIAG, 403, authorized(nonce, {"x-taskflow-diagnostic-token": [cfg.token,cfg.token]}));
      await check("wrong origin", DIAG, 403, authorized(nonce, {origin:"https://example.invalid"}));
      const absentOrigin = authorized(nonce);
      delete absentOrigin.headers.origin;
      await check("missing origin", DIAG, 403, absentOrigin);
      await check("invalid JSON", DIAG, 400, {...authorized(nonce),body:"{"});
      await check("invalid challenge", DIAG, 400, {...authorized(nonce),body:'{"challenge":"invalid"}'});
      await check("oversize", DIAG, 413, {...authorized(nonce),body:" ".repeat(513)});
      await check("wrong media", DIAG, 415, authorized(nonce, {"content-type":"text/plain"}));
      await check("wrong encoding", DIAG, 415, authorized(nonce, {"content-encoding":"gzip"}));
      for (const method of ["GET","PUT","PATCH","DELETE","OPTIONS","HEAD"])
        await check("active " + method, DIAG, 404, {method});
      const spoof = {"x-forwarded-for":"192.0.2.99","x-real-ip":"192.0.2.99",
        "forwarded":"for=192.0.2.99","x-nf-client-connection-ip":"192.0.2.99",
        "cf-connecting-ip":"192.0.2.99"};
      for (const [key,value] of Object.entries(spoof))
        compare("spoof equality " + key, same(await check("spoof " + key, DIAG, 200, authorized(nonce,{[key]:value}))));
      compare("combined equality", same(await check("combined spoof", DIAG, 200, authorized(nonce,spoof))));
      compare("duplicate equality", same(await check("duplicate spoof", DIAG, 200,
        authorized(nonce,{"x-forwarded-for":["192.0.2.99","198.51.100.99"]}))));
      for (let batch=0; batch<2; batch++) {
        const settled = await Promise.allSettled(Array.from({length:4}, (_,i) =>
          check("concurrent "+batch+"-"+i, DIAG, 200, authorized(nonce))));
        compare("concurrent equality "+batch, settled.every(v=>v.status==="fulfilled" && same(v.value)));
      }
      compare("final baseline equality", same(await check("final baseline", DIAG, 200, authorized(nonce))));
    } else throw fail();
    return { requests, passed: true, mode: cfg.mode };
  }
  // One invocation only, including failed runs. No retry within the harness.
  let started = false;
  return { async run() { if (started) throw fail(); started = true; return run(); } };
}

export async function main(args, env, output = console.log, send = transport) {
  if (args.length === 0 || (args.length === 1 && args[0] === "--plan")) {
    output("PLAN ONLY: no network requests. Hosted execution requires separate approval.");
    return 0;
  }
  try {
    if (args.length !== 2 || args[0] !== "--execute") throw fail();
    const cfg = config(env,args[1]);
    const result = await createHarness(cfg,send,event=>output(JSON.stringify(event))).run();
    output(JSON.stringify(result));
    return 0;
  } catch {
    output("FAIL: verification stopped. No retry. Review sanitized checks.");
    return 1;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exitCode = await main(process.argv.slice(2),process.env);

import { relayAllowed, allowed } from "./production.mjs";
import { origin, endpoint, keyOK, reply, sign, readBody } from "./boundary.mjs";
import { normalizeClientIp } from "../src/lib/security/client-ip.ts";
import { createHmac } from "node:crypto";
import { Buffer } from "node:buffer";

const worker = {
  async fetch(req, env) {
    const base = env.TASKFLOW_RELAY_ORIGIN;
    if (
      !relayAllowed(base) ||
      new URL(req.url).origin !== base ||
      req.headers.get("origin") !== origin
    )
      return reply(403);
    const headers = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST",
      "Access-Control-Allow-Headers": "content-type",
      Vary: "Origin",
      "Cache-Control": "no-store",
    };
    if (req.method === "OPTIONS")
      return new Response(null, { status: 204, headers });
    const result = await relay(req, env, base);
    for (const [name, value] of Object.entries(headers))
      result.headers.set(name, value);
    return result;
  },
};
async function relay(req, env, base) {
  try {
    if (env.TASKFLOW_RELAY_ENABLED !== "true" || !env.SUBMISSION_LIMIT)
      return reply(503);
    const key = env.TASKFLOW_RELAY_KEY;
    const ip = normalizeClientIp(req.headers.get("cf-connecting-ip") || "");
    if (!keyOK(key) || !ip) return reply(503);
    const action =
      req.url === base + "/api/contact"
        ? "contact"
        : req.url === base + "/api/waitlist"
          ? "waitlist"
          : null;
    if (!action || req.headers.get("origin") !== origin) return reply(403);
    if (req.method !== "POST") return reply(405);
    if (req.headers.get("content-type") !== "application/json")
      return reply(415);
    const body = await readBody(req);
    if (!body || !allowed(action, body)) return reply(400);
    const visitor = createHmac("sha256", Buffer.from(key, "hex"))
      .update("taskflow-visitor-v1\0" + ip)
      .digest("hex");
    if ((await env.SUBMISSION_LIMIT.limit({ key: visitor })).success !== true)
      return reply(429);
    const time = String(Date.now());
    const res = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(18500)]),
      headers: {
        "content-type": "application/json",
        origin,
        "x-action": action,
        "x-visitor": visitor,
        "x-time": time,
        "x-signature": sign(key, time, action, visitor, body),
      },
      body,
    });
    if ([400, 429].includes(res.status)) return reply(res.status);
    const expected = action === "contact" ? 201 : 200;
    return reply(
      res.status === expected && (await res.json()).success === true
        ? expected
        : 503,
    );
  } catch {
    return reply(503);
  }
}
export default worker;

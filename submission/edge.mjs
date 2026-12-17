import { secretName, allowed } from "./production.mjs";
import {
  origin,
  project,
  keyOK,
  reply,
  readBody,
  sign,
  matches,
} from "./boundary.mjs";
import { POST as contact } from "../src/app/api/contact/route.ts";
import { POST as waitlist } from "../src/app/api/waitlist/route.ts";
const admitted = new WeakMap();
export const deploymentAddress = (req) => admitted.get(req);
export const resolveClientHash = deploymentAddress;

export async function submit(req) {
  try {
    const env = Deno.env;
    const key = env.get("TASKFLOW_RELAY_KEY");
    const replay = env.get("TURNSTILE_REPLAY_HMAC_SECRET");
    const secret = env.get(secretName);
    if (
      env.get("SUPABASE_URL") !== project ||
      env.get("TASKFLOW_SUBMIT_ENABLED") !== "true" ||
      env.get("LEAD_RETENTION_READY") !== "true" ||
      !keyOK(key) ||
      !keyOK(replay) ||
      !secret ||
      new Set([key, replay, secret]).size !== 3 ||
      !env.get("TASKFLOW_DB_KEY")?.startsWith("sb_secret_")
    )
      return reply(503);
    if (
      req.method !== "POST" ||
      req.headers.get("origin") !== origin ||
      req.headers.get("content-type") !== "application/json"
    )
      return reply(403);
    const action = req.headers.get("x-action"),
      visitor = req.headers.get("x-visitor"),
      time = req.headers.get("x-time");
    if (
      !["contact", "waitlist"].includes(action) ||
      !keyOK(visitor) ||
      !/^\d{13}$/.test(time) ||
      Math.abs(Date.now() - Number(time)) > 30000 ||
      !keyOK(req.headers.get("x-signature"))
    )
      return reply(403);
    const body = await readBody(req);
    if (
      !body ||
      !matches(
        sign(key, time, action, visitor, body),
        req.headers.get("x-signature"),
      )
    )
      return reply(403);
    if (!allowed(action, body)) return reply(400);
    const request = new Request(origin + "/api/" + action, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body,
      signal: req.signal,
    });
    admitted.set(request, visitor);
    return await (action === "contact" ? contact : waitlist)(request);
  } catch {
    return reply(503);
  }
}

// Verification rehearsal only. No lead data, database client or authority to submit.
import { verifyTurnstile } from "../src/lib/security/turnstile.ts";
const origin = "https://taskflow-by-narendra.netlify.app";
const project = "https://kdqirzeoadjfyairdous.supabase.co";

export async function check(req) {
  const headers = {
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST",
    "Access-Control-Allow-Headers": "content-type",
    "Vary": "Origin",
  };
  const reply = status => new Response(null, { status, headers });
  if (req.headers.get("origin") !== origin) return reply(403);
  if (req.method === "OPTIONS") return reply(204);
  if (req.method !== "POST") return reply(405);
  if (Deno.env.get("SUPABASE_URL") !== project ||
      Deno.env.get("TASKFLOW_VERIFY_ONLY") !== "enabled") return reply(503);
  if (req.headers.get("content-type") !== "application/json") return reply(415);
  if (!req.body || Number(req.headers.get("content-length")) > 4096) return reply(413);
  const reader = req.body.getReader();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    reader.cancel().catch(() => {});
  }, 2000);
  let data;
  try {
    const bytes = new Uint8Array(4096);
    let size = 0;
    for (;;) {
      const {done, value} = await reader.read();
      if (timedOut) return reply(408);
      if (done) break;
      if (value.length > bytes.length - size) {
        reader.cancel().catch(() => {});
        return reply(413);
      }
      bytes.set(value, size);
      size += value.length;
    }
    data = JSON.parse(new TextDecoder("utf-8", {fatal:true}).decode(bytes.subarray(0,size)));
  } catch { return reply(400); }
  finally { clearTimeout(timer); reader.releaseLock(); }
  if (!data || Object.keys(data).length !== 2 ||
      !["contact","waitlist"].includes(data.action) ||
      typeof data.token !== "string" || !data.token.trim()) return reply(400);
  const result = await verifyTurnstile(req, data.token, data.action);
  return reply(result === "verified" ? 204 : result === "rejected" ? 400 : 503);
}

import { createHmac, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";
export const origin = "https://taskflow-by-narendra.netlify.app";
export const project = "https://kdqirzeoadjfyairdous.supabase.co";
export const endpoint = project + "/functions/v1/taskflow-submit";
export const keyOK = (s) => typeof s === "string" && /^[a-f0-9]{64}$/.test(s);
export const reply = (status) =>
  Response.json(
    { success: status === 200 || status === 201 },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...(status === 429 ? { "Retry-After": "60" } : {}),
      },
    },
  );
export function sign(key, time, action, visitor, body) {
  return createHmac("sha256", Buffer.from(key, "hex"))
    .update(
      JSON.stringify([
        "taskflow-submit-v1",
        origin,
        time,
        action,
        visitor,
        body,
      ]),
    )
    .digest("hex");
}
export function matches(expected, received) {
  return (
    keyOK(received) &&
    timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(received, "hex"))
  );
}
export async function readBody(req) {
  if (!req.body || Number(req.headers.get("content-length")) > 16384)
    return null;
  const reader = req.body.getReader();
  const bytes = new Uint8Array(16384);
  let size = 0,
    expired = false;
  const timer = setTimeout(() => {
    expired = true;
    void reader.cancel().catch(() => {});
  }, 2000);
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (expired || req.signal.aborted) return null;
      if (done) break;
      if (value.length > bytes.length - size) {
        void reader.cancel().catch(() => {});
        return null;
      }
      bytes.set(value, size);
      size += value.length;
    }
    return new TextDecoder("utf-8", { fatal: true }).decode(
      bytes.subarray(0, size),
    );
  } finally {
    clearTimeout(timer);
    reader.releaseLock();
  }
}

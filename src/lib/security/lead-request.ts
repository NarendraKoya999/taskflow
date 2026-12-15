import { BODY_TIMEOUT_MS } from "../lead-timeouts";
import "server-only";
import { deploymentAddress } from "./netlify-access";
import { isolatedLeadTestAllowed } from "./test-access";

const MAX_BODY_BYTES = 16 * 1024;

export function leadResponse(status: number, message: string, headers?: Record<string, string>) {
  return Response.json({ success: status >= 200 && status < 300, message }, {
    status, headers: { "Cache-Control": "no-store", ...headers },
  });
}

export async function readLeadRequest(request: Request): Promise<{ ok: true; data: unknown } | { ok: false; response: Response }> {
  const fail = (status: number, message: string) => ({ ok: false as const, response: leadResponse(status, message) });
  if (process.env.LEAD_SUBMISSIONS_ENABLED !== "true" || (!deploymentAddress(request) && !isolatedLeadTestAllowed(request))) return fail(503, "Submissions are temporarily unavailable.");
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (!configured) return fail(503, "Submissions are temporarily unavailable.");
  let origin: string;
  try { origin = new URL(configured).origin; } catch { return fail(503, "Submissions are temporarily unavailable."); }
  if (request.headers.get("origin") !== origin) return fail(403, "Request origin is not allowed.");
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return fail(415, "Expected application/json.");
  const length = request.headers.get("content-length");
  if (length !== null && Number(length) > MAX_BODY_BYTES) return fail(413, "Request body is too large.");
  if (!request.body) return fail(400, "Invalid request.");
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let body = "";
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => undefined);
  }, BODY_TIMEOUT_MS);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (timedOut) return fail(408, "Request timed out.");
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        void reader.cancel().catch(() => undefined);
        return fail(413, "Request body is too large.");
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    return { ok: true, data: JSON.parse(body) as unknown };
  } catch {
    return timedOut ? fail(408, "Request timed out.") : fail(400, "Invalid request.");
  } finally {
    clearTimeout(timer);
    reader.releaseLock();
  }
}

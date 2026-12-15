import { authorizeDiagnostic } from "@/lib/security/diagnostic-auth";
import { readDiagnosticBody } from "@/lib/security/diagnostic-request";
import { readDiagnosticClientIp } from "@/lib/security/diagnostic-client-ip";
import { createDiagnosticFingerprint } from "@/lib/security/diagnostic-fingerprint";

// Use the default Node.js runtime with Cache Components enabled.

const headers = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

function reject(status: number) {
  return Response.json({ ok: false }, {
    status, headers: status === 405 ? { ...headers, Allow: "POST" } : headers,
  });
}

export async function POST(request: Request) {
  try {
    const authorization = authorizeDiagnostic(request);
    if (!authorization.ok) return reject(authorization.status);

    // Require the actual request URL to match the configured site too.
    // Adapter URL reconstruction must be verified during hosted testing.
    const url = new URL(request.url);
    if (url.origin !== process.env.TASKFLOW_DIAGNOSTIC_ORIGIN ||
        url.pathname !== "/api/internal/client-context-check" || url.search || url.hash) {
      return reject(403);
    }

    const input = await readDiagnosticBody(request);
    if (!input.ok) return reject(input.status);
    if (request.signal.aborted) return reject(400);

    // Recheck after the asynchronous body read; do not use stale authorization.
    const current = authorizeDiagnostic(request);
    if (!current.ok) return reject(current.status);
    if (current.expiresAt !== authorization.expiresAt) return reject(404);
    if (current.hmacSecret !== authorization.hmacSecret ||
        url.origin !== process.env.TASKFLOW_DIAGNOSTIC_ORIGIN) return reject(403);

    const identity = readDiagnosticClientIp();
    if (!identity) return reject(503);
    const fingerprint = createDiagnosticFingerprint(identity.ip, input.challenge, current.hmacSecret);
    if (!fingerprint) return reject(503);

    // Do not release a fingerprint if the deadline passed during synchronous work.
    if (Date.now() >= current.expiresAt) return reject(404);
    return Response.json({ ok: true, family: identity.family, fingerprint }, { headers });
  } catch {
    return reject(503);
  }
}

// Explicit handlers prevent automatic OPTIONS behavior and caching of errors.
// No CORS permission or diagnostic information is returned for other methods.
function unsupported() { return reject(404); }
export const GET = unsupported;
export const PUT = unsupported;
export const PATCH = unsupported;
export const DELETE = unsupported;
export const OPTIONS = unsupported;
export function HEAD() { return new Response(null, { status: 404, headers }); }

import "server-only";
import { timingSafeEqual } from "node:crypto";

const MAX_LIFETIME_MS = 60 * 60 * 1000;
const UTC_TIMESTAMP = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$/;
const SECRET = /^[a-f0-9]{64}$/;
const validSecret = (value: string | undefined | null): value is string =>
  typeof value === "string" && value.length === 64 && SECRET.test(value);
const DISABLED_FLAGS = [
  "LEAD_SUBMISSIONS_ENABLED", "LEAD_INTEGRATION_TEST_MODE",
  "NEXT_PUBLIC_LEAD_FORM_TEST_MODE", "NEXT_PUBLIC_TURNSTILE_WIDGET_TEST_MODE",
  "TURNSTILE_TEST_MODE",
] as const;
const ABSENT_CREDENTIALS = [
  "SUPABASE_URL", "SUPABASE_SECRET_KEY", "TURNSTILE_SECRET_KEY",
  "NEXT_PUBLIC_TURNSTILE_SITE_KEY", "LEAD_TEST_TOKEN",
  "RATE_LIMIT_HMAC_SECRET", "TURNSTILE_REPLAY_HMAC_SECRET",
] as const;

export type DiagnosticAuthorization =
  | { ok: true; hmacSecret: string; expiresAt: number }
  | { ok: false; status: 404 | 403 | 405 };

function canonicalHttpsOrigin(value: string | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === value &&
      !url.username && !url.password;
  } catch {
    return false;
  }
}

/** Require a canonical UTC timestamp and at most one hour of remaining validity. */
function diagnosticExpiry(value: string | undefined): number | null {
  if (!value || value.length !== 24 || !UTC_TIMESTAMP.test(value)) return null;
  const expiresAt = Date.parse(value);
  if (!Number.isFinite(expiresAt) || new Date(expiresAt).toISOString() !== value) return null;
  const remaining = expiresAt - Date.now();
  return Number.isFinite(remaining) && remaining > 0 && remaining <= MAX_LIFETIME_MS
    ? expiresAt : null;
}

/** Evaluate on every request; never infer authorization from forwarding headers. */
export function authorizeDiagnostic(request: Request): DiagnosticAuthorization {
  if (process.env.TASKFLOW_DIAGNOSTIC_ENABLED !== "true" ||
      process.env.NODE_ENV !== "production" ||
      DISABLED_FLAGS.some(key => process.env[key] !== "false") ||
      ABSENT_CREDENTIALS.some(key => Boolean(process.env[key]))) {
    return { ok: false, status: 404 };
  }

  const expiresAt = diagnosticExpiry(process.env.TASKFLOW_DIAGNOSTIC_EXPIRES_AT);
  if (expiresAt === null) return { ok: false, status: 404 };

  const origin = process.env.TASKFLOW_DIAGNOSTIC_ORIGIN;
  const token = process.env.TASKFLOW_DIAGNOSTIC_AUTH_TOKEN;
  const hmacSecret = process.env.TASKFLOW_DIAGNOSTIC_HMAC_SECRET;
  if (!canonicalHttpsOrigin(origin) || !validSecret(token) ||
      !validSecret(hmacSecret) || token === hmacSecret) {
    return { ok: false, status: 404 };
  }

  // Origin is an additional constraint, not an authentication credential.
  const supplied = request.headers.get("x-taskflow-diagnostic-token");
  if (!validSecret(supplied) ||
      !timingSafeEqual(Buffer.from(token, "hex"), Buffer.from(supplied, "hex"))) {
    return { ok: false, status: 403 };
  }
  if (request.headers.get("origin") !== origin) return { ok: false, status: 403 };
  if (request.method !== "POST") return { ok: false, status: 405 };
  return { ok: true, hmacSecret, expiresAt };
}

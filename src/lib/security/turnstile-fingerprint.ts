import "server-only";
import { createHmac } from "node:crypto";
import { isolatedLeadTestAllowed } from "./test-access";

/** Fingerprint only; does not validate or redeem a Cloudflare token. */
export function fingerprintTurnstileToken(token: unknown, secret: string | undefined): string | null {
  if (!secret || !/^[0-9a-f]{64}$/.test(secret)) return null;
  if (typeof token !== "string" || token.length === 0 || token.length > 2048 ||
      /[^\x21-\x7e]/.test(token)) return null;
  return createHmac("sha256", Buffer.from(secret, "hex"))
    .update("taskflow:turnstile-token:v1\0", "utf8")
    .update(token, "utf8")
    .digest("hex");
}

/** Call only after successful Siteverify; no endpoint-specific domain separation. */
export function resolveTurnstileFingerprint(token: unknown): string | null {
  const secret = process.env.TURNSTILE_REPLAY_HMAC_SECRET;
  if (secret === process.env.RATE_LIMIT_HMAC_SECRET ||
      secret === process.env.LEAD_TEST_TOKEN ||
      secret === process.env.SUPABASE_SECRET_KEY ||
      secret === process.env.TURNSTILE_SECRET_KEY) return null;
  return fingerprintTurnstileToken(token, secret);
}

/**
 * Only call after successful Siteverify. An optional synthetic identity is
 * restricted to authenticated local tests using the official passing dummy.
 * It is never sent to Cloudflare and never skips the redemption RPC.
 */
export function resolveVerifiedTurnstileFingerprint(request: Request, token: unknown): string | null {
  const identity = request.headers.get("x-taskflow-test-challenge");
  if (identity === null) return resolveTurnstileFingerprint(token);
  if (process.env.TURNSTILE_TEST_MODE !== "true" ||
      process.env.LEAD_SUBMISSIONS_ENABLED !== "true" ||
      process.env.TURNSTILE_SECRET_KEY !== "1x0000000000000000000000000000000AA" ||
      token !== "XXXX.DUMMY.TOKEN.XXXX" ||
      !isolatedLeadTestAllowed(request) ||
      identity.length !== 32 || !/^[0-9a-f]{32}$/.test(identity)) return null;

  // Validate the dedicated key and its isolation using the existing resolver.
  if (!resolveTurnstileFingerprint(token)) return null;
  const secret = process.env.TURNSTILE_REPLAY_HMAC_SECRET!;
  return createHmac("sha256", Buffer.from(secret, "hex"))
    .update("taskflow:turnstile-test-challenge:v1\0", "utf8")
    .update(identity, "utf8")
    .digest("hex");
}

import "server-only";
import { createHmac } from "node:crypto";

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

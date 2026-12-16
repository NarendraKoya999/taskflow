import { TURNSTILE_TIMEOUT_MS } from "../lead-timeouts";
import "server-only";
import { isolatedLeadTestAllowed } from "./test-access";

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TEST_KEYS = new Set([
  "1x0000000000000000000000000000000AA",
  "2x0000000000000000000000000000000AA",
  "3x0000000000000000000000000000000AA",
]);
const DUMMY_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";
const REJECT_CODES = new Set(["missing-input-response", "invalid-input-response", "timeout-or-duplicate"]);

export type TurnstileResult = "verified" | "rejected" | "unavailable";
export type TurnstileAction = "waitlist" | "contact";

// Siteverify remains authoritative; this is an additional application age bound.
const MAX_AGE_MS = 300_000;
const FUTURE_SKEW_MS = 5_000;

function checkChallengeFreshness(value: unknown): TurnstileResult {
  // Accept the documented UTC ISO timestamp with optional millisecond precision.
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) {
    return "unavailable";
  }
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "unavailable";
  const canonical = value.replace(/(?:\.(\d{1,3}))?Z$/, (_, fraction: string | undefined) =>
    "." + (fraction ?? "").padEnd(3, "0") + "Z");
  // Date.parse can normalize invalid calendar dates; reject those explicitly.
  if (new Date(timestamp).toISOString() !== canonical) return "unavailable";
  const age = Date.now() - timestamp;
  if (age < -FUTURE_SKEW_MS) return "unavailable";
  return age >= MAX_AGE_MS ? "rejected" : "verified";
}

/** No raw IP, token or credential logging. No retries. */
export async function verifyTurnstile(
  request: Request,
  token: unknown,
  action: TurnstileAction,
): Promise<TurnstileResult> {
  if (typeof token !== "string" || !token.length || token.length > 2048 ||
      /\s/.test(token)) return "rejected";

  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || secret !== secret.trim()) return "unavailable";
  const testing = process.env.TURNSTILE_TEST_MODE === "true";
  const dummyKey = TEST_KEYS.has(secret);
  if (testing) {
    if (!dummyKey || !isolatedLeadTestAllowed(request) ||
        process.env.LEAD_SUBMISSIONS_ENABLED !== "true") return "unavailable";
    if (token !== DUMMY_TOKEN) return "rejected";
  } else if (dummyKey || token === DUMMY_TOKEN) {
    return "unavailable";
  }

  let hostname: string;
  try {
    const site = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "");
    if (!testing && (site.protocol !== "https:" || site.username || site.password ||
        site.pathname !== "/" || site.search || site.hash)) return "unavailable";
    hostname = testing ? "example.com" : site.hostname;
  } catch {
    return "unavailable";
  }

  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(TURNSTILE_TIMEOUT_MS)]);
    signal.throwIfAborted();
    const response = await fetch(SITEVERIFY, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token }),
      cache: "no-store",
      redirect: "error",
      signal,
    });
    if (!response.ok) return "unavailable";
    const result: unknown = await response.json();
    signal.throwIfAborted();
    if (!result || typeof result !== "object" || !("success" in result)) return "unavailable";
    const data = result as Record<string, unknown>;
    const codes = data["error-codes"];
    if (data.success === false) {
      return Array.isArray(codes) && codes.length > 0 &&
        codes.every(code => typeof code === "string" && REJECT_CODES.has(code))
        ? "rejected" : "unavailable";
    }
    if (data.success !== true || !Array.isArray(codes) || codes.length !== 0 ||
        typeof data.hostname !== "string") return "unavailable";
    if (data.hostname !== hostname) return "rejected";
    // Dummy verification omits action, returns example.com and may use a fixed timestamp.
    // This exception is restricted to the authenticated loopback test gate above.
    if (testing) return data.action === undefined ? "verified" : "rejected";
    if (data.action !== action) return "rejected";
    return checkChallengeFreshness(data.challenge_ts);
  } catch {
    return "unavailable";
  }
}

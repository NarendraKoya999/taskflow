import "server-only";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { leadResponse } from "./lead-request";

/**
 * Call only after successful Siteverify and server-side fingerprinting.
 * A null result permits the caller to continue; any response stops admission.
 * The caller supplies the shared database deadline. Never refund or retry a
 * redemption: cancellation or transport failure can hide a committed write.
 */
export async function redeemTurnstileFingerprint(
  client: ReturnType<typeof createSupabaseServerClient>,
  fingerprint: unknown,
  signal: AbortSignal,
): Promise<Response | null> {
  const unavailable = () => leadResponse(503, "Submissions are temporarily unavailable.");
  if (typeof fingerprint !== "string" || fingerprint.length !== 64 ||
      !/^[a-f0-9]{64}$/.test(fingerprint)) return unavailable();

  try {
    signal.throwIfAborted();
    const { data, error } = await client.rpc("taskflow_redeem_turnstile_token", {
      p_token_hash: fingerprint,
    }).abortSignal(signal);
    signal.throwIfAborted();
    if (error !== null) return unavailable();
    if (data === "redeemed") return null;
    if (data === "duplicate") return leadResponse(400, "Please complete a fresh security check.");
    // Includes capacity, invalid, unavailable and all unexpected values.
    return unavailable();
  } catch {
    return unavailable();
  }
}

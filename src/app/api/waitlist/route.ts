import { DATABASE_TIMEOUT_MS } from "@/lib/lead-timeouts";
import { waitlistRequestSchema } from "@/lib/validation/leads";
import { leadResponse, readLeadRequest } from "@/lib/security/lead-request";
import { takeClientSubmissionSlot, takeSubmissionSlot } from "@/lib/security/submission-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { resolveVerifiedTurnstileFingerprint } from "@/lib/security/turnstile-fingerprint";
import { redeemTurnstileFingerprint } from "@/lib/security/turnstile-redemption";
import { resolveClientHash } from "@/lib/security/client-identity";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const input = await readLeadRequest(request);
    if (!input.ok) return input.response;
    const parsed = waitlistRequestSchema.safeParse(input.data);
    if (!parsed.success) return leadResponse(400, "Please provide a valid email and consent.");
    const clientHash = resolveClientHash(request);
    if (!clientHash) return leadResponse(503, "Submissions are temporarily unavailable.");
    const verification = await verifyTurnstile(request, parsed.data.turnstileToken, "waitlist");
    if (verification === "rejected") return leadResponse(400, "Please complete a fresh security check.");
    if (verification !== "verified") return leadResponse(503, "Submissions are temporarily unavailable.");
    request.signal.throwIfAborted();
    const fingerprint = resolveVerifiedTurnstileFingerprint(request, parsed.data.turnstileToken);
    if (!fingerprint) return leadResponse(503, "Submissions are temporarily unavailable.");
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(DATABASE_TIMEOUT_MS)]);
    const client = createSupabaseServerClient();
    const redemption = await redeemTurnstileFingerprint(client, fingerprint, signal);
    if (redemption) return redemption;
    signal.throwIfAborted();
    const clientLimited = await takeClientSubmissionSlot(client, "waitlist", clientHash, signal);
    if (clientLimited) return clientLimited;
    signal.throwIfAborted();
    const limited = await takeSubmissionSlot(client, "waitlist", signal);
    if (limited) return limited;
    signal.throwIfAborted();
    const { error } = await client.from("waitlist_subscribers").insert({
      email: parsed.data.email, consent_at: new Date().toISOString(), source: "landing_page",
    }).abortSignal(signal);
    if (error && error.code !== "23505") return leadResponse(503, "Submissions are temporarily unavailable.");
    return leadResponse(200, "Your request has been received.");
  } catch {
    return leadResponse(503, "Submissions are temporarily unavailable.");
  }
}

import { DATABASE_TIMEOUT_MS } from "@/lib/lead-timeouts";
import { contactRequestSchema } from "@/lib/validation/leads";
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
    const parsed = contactRequestSchema.safeParse(input.data);
    if (!parsed.success) return leadResponse(400, "Please check your contact details and message.");
    const clientHash = resolveClientHash(request);
    if (!clientHash) return leadResponse(503, "Submissions are temporarily unavailable.");
    const verification = await verifyTurnstile(request, parsed.data.turnstileToken, "contact");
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
    const clientLimited = await takeClientSubmissionSlot(client, "contact", clientHash, signal);
    if (clientLimited) return clientLimited;
    signal.throwIfAborted();
    const limited = await takeSubmissionSlot(client, "contact", signal);
    if (limited) return limited;
    signal.throwIfAborted();
    const { name, email, subject, message } = parsed.data;
    const { error } = await client.from("contact_inquiries").insert({ name, email, subject, message, submission_id: parsed.data.submissionId }).abortSignal(signal);
    // Only the named retry constraint is a success. Other conflicts fail closed.
    const retry = error?.code === "23505" && error.message?.includes('"contact_inquiries_submission_id_key"');
    if (error && !retry) return leadResponse(503, "Submissions are temporarily unavailable.");
    return leadResponse(201, "Your inquiry has been submitted.");
  } catch {
    return leadResponse(503, "Submissions are temporarily unavailable.");
  }
}

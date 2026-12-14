import { contactSchema } from "@/lib/validation/leads";
import { leadResponse, readLeadRequest } from "@/lib/security/lead-request";
import { takeClientSubmissionSlot, takeSubmissionSlot } from "@/lib/security/submission-limit";
import { resolveClientHash } from "@/lib/security/client-identity";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const input = await readLeadRequest(request);
    if (!input.ok) return input.response;
    const parsed = contactSchema.safeParse(input.data);
    if (!parsed.success) return leadResponse(400, "Please check your contact details and message.");
    const clientHash = resolveClientHash(request);
    if (!clientHash) return leadResponse(503, "Submissions are temporarily unavailable.");
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(6000)]);
    const client = createSupabaseServerClient();
    const clientLimited = await takeClientSubmissionSlot(client, "contact", clientHash, signal);
    if (clientLimited) return clientLimited;
    signal.throwIfAborted();
    const limited = await takeSubmissionSlot(client, "contact", signal);
    if (limited) return limited;
    signal.throwIfAborted();
    const { name, email, subject, message } = parsed.data;
    const { error } = await client.from("contact_inquiries").insert({ name, email, subject, message }).abortSignal(signal);
    if (error) return leadResponse(503, "Submissions are temporarily unavailable.");
    return leadResponse(201, "Your inquiry has been submitted.");
  } catch {
    return leadResponse(503, "Submissions are temporarily unavailable.");
  }
}

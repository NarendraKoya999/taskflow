import { contactSchema } from "@/lib/validation/leads";
import { leadResponse, readLeadRequest } from "@/lib/security/lead-request";
import { takeSubmissionSlot } from "@/lib/security/submission-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const input = await readLeadRequest(request);
    if (!input.ok) return input.response;
    const parsed = contactSchema.safeParse(input.data);
    if (!parsed.success) return leadResponse(400, "Please check your contact details and message.");
    const client = createSupabaseServerClient();
    const limited = await takeSubmissionSlot(client, "contact");
    if (limited) return limited;
    const { name, email, subject, message } = parsed.data;
    const { error } = await client.from("contact_inquiries").insert({ name, email, subject, message });
    if (error) return leadResponse(503, "Submissions are temporarily unavailable.");
    return leadResponse(201, "Your inquiry has been submitted.");
  } catch {
    return leadResponse(503, "Submissions are temporarily unavailable.");
  }
}

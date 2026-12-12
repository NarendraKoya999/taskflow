import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { leadResponse } from "./lead-request";

export async function takeSubmissionSlot(client: ReturnType<typeof createSupabaseServerClient>, endpoint: "waitlist" | "contact") {
  const { data, error } = await client.rpc("taskflow_take_submission_slot", { p_endpoint: endpoint });
  if (error || typeof data !== "boolean") return leadResponse(503, "Submissions are temporarily unavailable.");
  if (!data) return leadResponse(429, "Too many requests. Please try again shortly.", { "Retry-After": "60" });
  return null;
}

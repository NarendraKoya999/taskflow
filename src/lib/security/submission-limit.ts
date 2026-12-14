import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { leadResponse } from "./lead-request";

export async function takeSubmissionSlot(client: ReturnType<typeof createSupabaseServerClient>, endpoint: "waitlist" | "contact", signal: AbortSignal) {
  const { data, error } = await client.rpc("taskflow_take_submission_slot", { p_endpoint: endpoint }).abortSignal(signal);
  if (error || typeof data !== "boolean") return leadResponse(503, "Submissions are temporarily unavailable.");
  if (!data) return leadResponse(429, "Too many requests. Please try again shortly.", { "Retry-After": "60" });
  return null;
}

export async function takeClientSubmissionSlot(client: ReturnType<typeof createSupabaseServerClient>, endpoint: "waitlist" | "contact", clientHash: string, signal: AbortSignal) {
  if (!/^[a-f0-9]{64}$/.test(clientHash)) return leadResponse(503, "Submissions are temporarily unavailable.");
  signal.throwIfAborted();
  const { data, error } = await client.rpc("taskflow_take_client_submission_slot", { p_endpoint: endpoint, p_client_hash: clientHash }).abortSignal(signal);
  if (error || typeof data !== "boolean") return leadResponse(503, "Submissions are temporarily unavailable.");
  if (!data) return leadResponse(429, "Too many requests. Please try again shortly.", { "Retry-After": "60" });
  return null;
}

import { SUBMISSION_TIMEOUT_MS } from "../lead-timeouts";
export type LeadResult = { success: boolean; message: string };
export type LeadMode = "disabled" | "local-test" | "widget-test" | "live";

export async function submitLead(endpoint: "waitlist" | "contact", payload: unknown, mode: LeadMode): Promise<LeadResult> {
  if (mode === "local-test") {
    return { success: true, message: "Validation passed. Local test only — no information was transmitted or stored." };
  }
  if (mode === "widget-test") return { success: true, message: "Local widget test completed. No lead information was transmitted or stored." };
  if (mode !== "live") return { success: false, message: "Submissions are temporarily unavailable." };
  const relay = process.env.NEXT_PUBLIC_TASKFLOW_RELAY_ORIGIN || "";
  if (relay && !/^https:\/\/taskflow-submit\.[a-z0-9-]+\.workers\.dev$/.test(relay)) {
    return { success: false, message: "Submissions are temporarily unavailable." };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SUBMISSION_TIMEOUT_MS);
  try {
    const response = await fetch(relay + "/api/" + endpoint, {
      method: "POST",
      redirect: "error",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
      cache: "no-store",
    });
    if (response.status === 429) return { success: false, message: "Too many requests. Please try again in a minute." };
    if (response.status === 400) return { success: false, message: "Please check your information and complete a fresh security check." };
    if (!response.ok) return { success: false, message: "Submissions are temporarily unavailable. Please try again later." };
    const result: unknown = await response.json();
    if (typeof result === "object" && result !== null && "success" in result && result.success === true) {
      return { success: true, message: endpoint === "waitlist" ? "Your request has been received." : "Your inquiry has been submitted." };
    }
    return { success: false, message: "We could not confirm your submission." };
  } catch {
    return { success: false, message: "We could not confirm your submission. Check your connection before trying again." };
  } finally {
    clearTimeout(timeout);
  }
}

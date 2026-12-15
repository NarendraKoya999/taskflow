import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: vi.fn(() => {
  throw new Error("Unexpected database client");
}) }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstile: vi.fn(() => {
  throw new Error("Unexpected verification");
}) }));
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { POST as waitlist } from "@/app/api/waitlist/route";
import { POST as contact } from "@/app/api/contact/route";

const origin = "https://taskflow-test.example.invalid";
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("LEAD_SUBMISSIONS_ENABLED", "false");
  vi.stubEnv("LEAD_INTEGRATION_TEST_MODE", "false");
  vi.stubEnv("TASKFLOW_DIAGNOSTIC_ENABLED", "true");
  vi.stubEnv("TASKFLOW_DIAGNOSTIC_ORIGIN", origin);
  vi.stubEnv("TASKFLOW_DIAGNOSTIC_AUTH_TOKEN", "ab".repeat(32));
  vi.stubEnv("TASKFLOW_DIAGNOSTIC_HMAC_SECRET", "cd".repeat(32));
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Unexpected outbound request"); }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("diagnostic lead isolation", () => {
  it.each([
    ["waitlist", waitlist, { email: "test@example.invalid", consent: true, turnstileToken: "synthetic" }],
    ["contact", contact, { name: "Test User", email: "test@example.invalid",
      subject: "Test inquiry", message: "Synthetic test message", turnstileToken: "synthetic" }],
  ] as const)("keeps %s disabled even with diagnostic credentials", async (endpoint, handler, body) => {
    const request = new Request(origin + "/api/" + endpoint, {
      method: "POST",
      headers: { origin, "content-type": "application/json",
        "x-taskflow-diagnostic-token": "ab".repeat(32),
        "x-taskflow-test-token": "ab".repeat(32) },
      body: JSON.stringify(body),
    });
    const response = await handler(request);
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ success: false, message: "Submissions are temporarily unavailable." });
    expect(request.bodyUsed).toBe(false);
    expect(createSupabaseServerClient).not.toHaveBeenCalled();
    expect(verifyTurnstile).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
});

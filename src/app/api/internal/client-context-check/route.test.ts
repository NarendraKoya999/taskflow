import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@netlify/functions", () => ({ getContext: vi.fn() }));
import { getContext } from "@netlify/functions";
import { createDiagnosticFingerprint } from "@/lib/security/diagnostic-fingerprint";
import { POST, GET, HEAD, OPTIONS } from "./route";

const origin = "https://taskflow-test.example.invalid";
const path = "/api/internal/client-context-check";
const token = "ab".repeat(32);
const secret = "cd".repeat(32);
const challenge = "01".repeat(32);
const ip = "192.0.2.1";
const sdk = vi.mocked(getContext);
function req(body = JSON.stringify({ challenge }), auth = token, url = origin + path) {
  return new Request(url, {
    method: "POST",
    headers: { origin, "content-type": "application/json", "x-taskflow-diagnostic-token": auth },
    body,
  });
}
beforeEach(() => {
  sdk.mockReset();
  sdk.mockReturnValue({ ip } as ReturnType<typeof getContext>);
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("TASKFLOW_DIAGNOSTIC_ENABLED", "true");
  vi.stubEnv("TASKFLOW_DIAGNOSTIC_ORIGIN", origin);
  vi.stubEnv("TASKFLOW_DIAGNOSTIC_AUTH_TOKEN", token);
  vi.stubEnv("TASKFLOW_DIAGNOSTIC_HMAC_SECRET", secret);
  for (const key of ["LEAD_SUBMISSIONS_ENABLED", "LEAD_INTEGRATION_TEST_MODE",
    "NEXT_PUBLIC_LEAD_FORM_TEST_MODE", "NEXT_PUBLIC_TURNSTILE_WIDGET_TEST_MODE",
    "TURNSTILE_TEST_MODE"]) vi.stubEnv(key, "false");
  for (const key of ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "TURNSTILE_SECRET_KEY",
    "NEXT_PUBLIC_TURNSTILE_SITE_KEY", "LEAD_TEST_TOKEN", "RATE_LIMIT_HMAC_SECRET",
    "TURNSTILE_REPLAY_HMAC_SECRET"]) vi.stubEnv(key, undefined);
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("diagnostic route integration", () => {
  it("returns only the challenge-specific digest and family without caching", async () => {
    const response = await POST(req());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const raw = await response.text();
    expect(JSON.parse(raw)).toEqual({
      ok: true, family: 4, fingerprint: createDiagnosticFingerprint(ip, challenge, secret),
    });
    for (const value of [ip, token, secret, challenge]) expect(raw).not.toContain(value);
    expect(sdk).toHaveBeenCalledTimes(1);
  });
  it("rejects disabled configuration before reading context or body", async () => {
    vi.stubEnv("TASKFLOW_DIAGNOSTIC_ENABLED", "false");
    const request = req();
    const response = await POST(request);
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: false });
    expect(request.bodyUsed).toBe(false);
    expect(sdk).not.toHaveBeenCalled();
  });
  it("rejects invalid authentication before body consumption", async () => {
    const request = req(undefined, "ef".repeat(32));
    const response = await POST(request);
    expect(response.status).toBe(403);
    expect(request.bodyUsed).toBe(false);
    expect(sdk).not.toHaveBeenCalled();
  });
  it.each([
    JSON.stringify({ challenge, ip }),
    '{"challenge":"' + challenge + '","challenge":"' + challenge + '"}',
    JSON.stringify({ challenge: "invalid" }),
    " ".repeat(513),
  ])("rejects invalid body without context access", async body => {
    const response = await POST(req(body));
    expect(response.status).toBe(body.length > 512 ? 413 : 400);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: false });
    expect(sdk).not.toHaveBeenCalled();
  });
  it("rejects an alternate request URL", async () => {
    const response = await POST(req(undefined, token, "https://other.example.invalid" + path));
    expect(response.status).toBe(403);
    expect(sdk).not.toHaveBeenCalled();
  });
  it("rejects missing provider context without disclosing exceptions", async () => {
    sdk.mockImplementation(() => { throw new Error("synthetic provider error"); });
    const response = await POST(req());
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: false });
  });
  it("does not expose information or CORS permission on GET, HEAD or OPTIONS", async () => {
    for (const response of [GET(), HEAD(), OPTIONS()]) {
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.has("access-control-allow-origin")).toBe(false);
    }
    expect(sdk).not.toHaveBeenCalled();
  });
});

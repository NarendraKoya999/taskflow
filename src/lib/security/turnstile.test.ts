import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { verifyTurnstile } from "./turnstile";

const dummyKey = "1x0000000000000000000000000000000AA";
const dummyToken = "XXXX.DUMMY.TOKEN.XXXX";
const gateToken = "ab".repeat(32);
const fetchMock = vi.fn<typeof fetch>();
const request = () => new Request("http://127.0.0.1:3000/api/waitlist", {
  headers: { "x-taskflow-test-token": gateToken },
});
const reply = (data: unknown, status = 200) => fetchMock.mockResolvedValueOnce(Response.json(data, { status }));
const now = Date.parse("2026-12-14T12:00:00.000Z");
const success = { success: true, hostname: "taskflow.example", action: "waitlist", "error-codes": [], challenge_ts: new Date(now).toISOString() };

beforeEach(() => {
  vi.spyOn(Date, "now").mockReturnValue(now);
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("TURNSTILE_TEST_MODE", "false");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "fictional-production-key");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://taskflow.example");
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
function localMode() {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("TURNSTILE_TEST_MODE", "true");
  vi.stubEnv("TURNSTILE_SECRET_KEY", dummyKey);
  vi.stubEnv("LEAD_INTEGRATION_TEST_MODE", "true");
  vi.stubEnv("LEAD_SUBMISSIONS_ENABLED", "true");
  vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:15421");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://127.0.0.1:3000");
  vi.stubEnv("LEAD_TEST_TOKEN", gateToken);
}

describe("verifyTurnstile", () => {
  it("accepts a matching real-mode response and sends only required fields", async () => {
    reply(success);
    expect(await verifyTurnstile(request(), "opaque-token", "waitlist")).toBe("verified");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    expect(init).toMatchObject({ method: "POST", redirect: "error", cache: "no-store" });
    expect(String(init?.body)).toBe("secret=fictional-production-key&response=opaque-token");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });
  it.each([undefined, null, 42, "", " ", "a b", "x".repeat(2049)])("rejects malformed token", async token => {
    expect(await verifyTurnstile(request(), token, "waitlist")).toBe("rejected");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it.each(["missing-input-response", "invalid-input-response", "timeout-or-duplicate"])("rejects %s", async code => {
    reply({ success: false, "error-codes": [code] });
    expect(await verifyTurnstile(request(), "opaque-token", "waitlist")).toBe("rejected");
  });
  it.each(["invalid-input-secret", "internal-error", "bad-request"])("fails closed on %s", async code => {
    reply({ success: false, "error-codes": [code] });
    expect(await verifyTurnstile(request(), "opaque-token", "waitlist")).toBe("unavailable");
  });
  it.each([{ ...success, hostname: "other.example" }, { ...success, action: "contact" }, { ...success, action: undefined }])("rejects wrong binding", async data => {
    reply(data);
    expect(await verifyTurnstile(request(), "opaque-token", "waitlist")).toBe("rejected");
  });
  it.each([null, {}, { success: "true" }, { success: true }, { ...success, "error-codes": ["internal-error"] }])("fails closed on malformed response", async data => {
    reply(data);
    expect(await verifyTurnstile(request(), "opaque-token", "waitlist")).toBe("unavailable");
  });
  it("fails closed on non-2xx", async () => {
    reply(success, 502);
    expect(await verifyTurnstile(request(), "opaque-token", "waitlist")).toBe("unavailable");
  });
  it("fails closed on network failure", async () => {
    fetchMock.mockRejectedValueOnce(new Error("network"));
    expect(await verifyTurnstile(request(), "opaque-token", "waitlist")).toBe("unavailable");
  });
  it("fails closed on invalid JSON", async () => {
    fetchMock.mockResolvedValueOnce(new Response("not JSON"));
    expect(await verifyTurnstile(request(), "opaque-token", "waitlist")).toBe("unavailable");
  });
  it("honors request cancellation", async () => {
    const controller = new AbortController();
    controller.abort();
    expect(await verifyTurnstile(new Request("https://taskflow.example", { signal: controller.signal }), "opaque-token", "waitlist")).toBe("unavailable");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("enforces a ten-second deadline without retrying", async () => {
    const clock = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValueOnce(clock.signal);
    fetchMock.mockImplementationOnce(async (_url, init) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    }));
    const pending = verifyTurnstile(request(), "opaque-token", "waitlist");
    expect(timeout).toHaveBeenCalledWith(10_000);
    clock.abort();
    expect(await pending).toBe("unavailable");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("rejects dummy credentials outside test mode", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", dummyKey);
    expect(await verifyTurnstile(request(), dummyToken, "waitlist")).toBe("unavailable");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("accepts documented dummy response only behind isolated gate", async () => {
    localMode();
    reply({ success: true, hostname: "example.com", "error-codes": [], challenge_ts: "2022-02-28T15:14:30.096Z" });
    expect(await verifyTurnstile(request(), dummyToken, "contact")).toBe("verified");
  });
  it.each([
    ["NODE_ENV", "production"],
    ["SUPABASE_URL", "https://example.supabase.co"],
    ["LEAD_INTEGRATION_TEST_MODE", "false"],
    ["LEAD_SUBMISSIONS_ENABLED", "false"],
    ["LEAD_TEST_TOKEN", "cd".repeat(32)],
    ["NEXT_PUBLIC_SITE_URL", "https://taskflow.example"],
    ["TURNSTILE_SECRET_KEY", "fictional-production-key"],
  ] as const)("blocks dummy mode for %s", async (key, value) => {
    localMode();
    vi.stubEnv(key, value);
    expect(await verifyTurnstile(request(), dummyToken, "waitlist")).toBe("unavailable");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("rejects non-dummy token in test mode", async () => {
    localMode();
    expect(await verifyTurnstile(request(), "opaque-token", "waitlist")).toBe("rejected");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it.each([
    [0, "verified"], [299999, "verified"], [300000, "rejected"],
    [300001, "rejected"], [600000, "rejected"],
    [-1, "verified"], [-5000, "verified"], [-5001, "unavailable"],
  ] as const)("checks challenge age %i ms", async (age, expected) => {
    reply({ ...success, challenge_ts: new Date(now - age).toISOString() });
    expect(await verifyTurnstile(request(), "opaque-token", "waitlist")).toBe(expected);
  });
  it.each([
    undefined, null, 123, "", "not-a-date", "2026-12-14",
    "2026-12-14T12:00:00", "2026-12-14T12:00:00+00:00",
    "2026-02-30T12:00:00.000Z", "2026-12-14T24:00:00Z",
    "2026-12-14T12:00:00.0000Z",
  ])("fails closed on malformed challenge timestamp", async challenge_ts => {
    reply({ ...success, challenge_ts });
    expect(await verifyTurnstile(request(), "opaque-token", "waitlist")).toBe("unavailable");
  });
  it.each(["2026-12-14T12:00:00Z", "2026-12-14T12:00:00.0Z", "2026-12-14T12:00:00.00Z"])("accepts documented UTC timestamp variants", async challenge_ts => {
    reply({ ...success, challenge_ts });
    expect(await verifyTurnstile(request(), "opaque-token", "waitlist")).toBe("verified");
  });
  it("checks age after response parsing, not at request start", async () => {
    fetchMock.mockImplementationOnce(async () => {
      vi.mocked(Date.now).mockReturnValue(now + 300000);
      return Response.json(success);
    });
    expect(await verifyTurnstile(request(), "opaque-token", "waitlist")).toBe("rejected");
  });
  it("applies freshness to contact action too", async () => {
    reply({ ...success, action: "contact", challenge_ts: new Date(now - 300000).toISOString() });
    expect(await verifyTurnstile(request(), "opaque-token", "contact")).toBe("rejected");
  });
  it("does not allow a real-mode response to bypass freshness using the dummy timestamp", async () => {
    reply({ ...success, challenge_ts: "2022-02-28T15:14:30.096Z" });
    expect(await verifyTurnstile(request(), "opaque-token", "waitlist")).toBe("rejected");
  });
  it("still accepts a dummy success without a timestamp only inside the isolated gate", async () => {
    localMode();
    reply({ success: true, hostname: "example.com", "error-codes": [] });
    expect(await verifyTurnstile(request(), dummyToken, "contact")).toBe("verified");
  });
  it("fails closed when secret is missing", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    expect(await verifyTurnstile(request(), "opaque-token", "waitlist")).toBe("unavailable");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

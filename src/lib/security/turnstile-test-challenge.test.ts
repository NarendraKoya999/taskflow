import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { resolveVerifiedTurnstileFingerprint, resolveTurnstileFingerprint } from "./turnstile-fingerprint";
import { verifyTurnstile } from "./turnstile";

const dummy = "XXXX.DUMMY.TOKEN.XXXX";
const key = "1x0000000000000000000000000000000AA";
const gate = "ab".repeat(32);
const identity = "01".repeat(16);
const origin = "http://127.0.0.1:3000";
function req(id: string | null = identity, action = "waitlist", auth = gate) {
  const headers = new Headers({ "x-taskflow-test-token": auth });
  if (id !== null) headers.set("x-taskflow-test-challenge", id);
  return new Request(origin + "/api/" + action, { headers });
}
beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("LEAD_INTEGRATION_TEST_MODE", "true");
  vi.stubEnv("LEAD_SUBMISSIONS_ENABLED", "true");
  vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:15421");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", origin);
  vi.stubEnv("LEAD_TEST_TOKEN", gate);
  vi.stubEnv("TURNSTILE_TEST_MODE", "true");
  vi.stubEnv("TURNSTILE_SECRET_KEY", key);
  vi.stubEnv("TURNSTILE_REPLAY_HMAC_SECRET", "cd".repeat(32));
  vi.stubEnv("RATE_LIMIT_HMAC_SECRET", "ef".repeat(32));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("isolated challenge identity", () => {
  it("uses stable domain-separated identities across endpoints", () => {
    const hash = resolveVerifiedTurnstileFingerprint(req(), dummy);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).toBe(resolveVerifiedTurnstileFingerprint(req(identity, "contact"), dummy));
    expect(hash).not.toBe(resolveVerifiedTurnstileFingerprint(req("02".repeat(16)), dummy));
    expect(hash).not.toBe(resolveTurnstileFingerprint(dummy));
    expect(hash).not.toBe(resolveTurnstileFingerprint(identity));
  });
  it("preserves ordinary fingerprints without a synthetic header", () => {
    expect(resolveVerifiedTurnstileFingerprint(req(null), dummy)).toBe(resolveTurnstileFingerprint(dummy));
    vi.stubEnv("NODE_ENV", "production");
    expect(resolveVerifiedTurnstileFingerprint(req(null), "real-token")).toBe(resolveTurnstileFingerprint("real-token"));
  });
  it.each([
    ["NODE_ENV", "production"],
    ["LEAD_INTEGRATION_TEST_MODE", "false"],
    ["LEAD_SUBMISSIONS_ENABLED", "false"],
    ["SUPABASE_URL", "https://example.supabase.co"],
    ["NEXT_PUBLIC_SITE_URL", "https://example.invalid"],
    ["LEAD_TEST_TOKEN", "00".repeat(32)],
    ["TURNSTILE_TEST_MODE", "false"],
    ["TURNSTILE_SECRET_KEY", "real-key"],
    ["TURNSTILE_SECRET_KEY", "2x0000000000000000000000000000000AA"],
    ["TURNSTILE_REPLAY_HMAC_SECRET", ""],
    ["TURNSTILE_REPLAY_HMAC_SECRET", gate],
    ["TURNSTILE_REPLAY_HMAC_SECRET", "ef".repeat(32)],
  ] as const)("fails closed with %s changed", (name, value) => {
    vi.stubEnv(name, value);
    expect(resolveVerifiedTurnstileFingerprint(req(), dummy)).toBeNull();
  });
  it.each(["", "a".repeat(31), "a".repeat(33), "A".repeat(32), "g".repeat(32), identity + "," + identity])("rejects malformed identity", id => {
    expect(resolveVerifiedTurnstileFingerprint(req(id), dummy)).toBeNull();
  });
  it("rejects incorrect test authentication", () => {
    expect(resolveVerifiedTurnstileFingerprint(req(identity, "waitlist", "bad"), dummy)).toBeNull();
  });
  it("rejects synthetic headers on non-dummy tokens", () => {
    expect(resolveVerifiedTurnstileFingerprint(req(), "real-token")).toBeNull();
  });
  it("keeps synthetic identity out of the actual Siteverify request", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      success: true, hostname: "example.com", "error-codes": [],
    }));
    vi.stubGlobal("fetch", fetchMock);
    const request = req();
    expect(await verifyTurnstile(request, dummy, "waitlist")).toBe("verified");
    expect(resolveVerifiedTurnstileFingerprint(request, dummy)).toMatch(/^[a-f0-9]{64}$/);
    expect(String(fetchMock.mock.calls[0][1]?.body)).toBe("secret=" + key + "&response=" + dummy);
  });
});

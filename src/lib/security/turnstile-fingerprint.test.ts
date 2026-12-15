import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { fingerprintTurnstileToken, resolveTurnstileFingerprint } from "./turnstile-fingerprint";
import { hashClientIp } from "./client-identity";

const key = "03".repeat(32);
const token = "synthetic-token-A";

afterEach(() => vi.unstubAllEnvs());

describe("fingerprintTurnstileToken", () => {
  it("matches an independently calculated HMAC vector", () => {
    expect(fingerprintTurnstileToken(token, key)).toBe(
      "4b841bc5185f5fccd45925f7f01904a9f87a20740d3ef78275e12785c4533bee"
    );
  });
  it("is deterministic and returns lowercase hex", () => {
    const hash = fingerprintTurnstileToken(token, key);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(fingerprintTurnstileToken(token, key)).toBe(hash);
  });
  it("preserves exact token bytes and case", () => {
    expect(fingerprintTurnstileToken(token, key)).not.toBe(fingerprintTurnstileToken(token.toLowerCase(), key));
  });
  it("separates different tokens and keys", () => {
    expect(fingerprintTurnstileToken(token, key)).not.toBe(fingerprintTurnstileToken("synthetic-token-B", key));
    expect(fingerprintTurnstileToken(token, key)).not.toBe(fingerprintTurnstileToken(token, "04".repeat(32)));
  });
  it("separates token and IP hash domains even with the same inputs", () => {
    expect(fingerprintTurnstileToken("192.0.2.1", key)).not.toBe(hashClientIp("192.0.2.1", key));
  });
  it.each(["x", "x".repeat(2048)])("accepts valid boundary lengths", value => {
    expect(fingerprintTurnstileToken(value, key)).toMatch(/^[a-f0-9]{64}$/);
  });
  it.each([undefined, null, 1, {}, "", " ", " a", "a ", "a b", "a\nb", "a\u0000b", "a\u007fb", "é", "x".repeat(2049)])("rejects invalid token input", value => {
    expect(fingerprintTurnstileToken(value, key)).toBeNull();
  });
  it.each([undefined, "", "a".repeat(63), "a".repeat(65), "g".repeat(64), "A".repeat(64), key + "\n"])("rejects invalid key input", value => {
    expect(fingerprintTurnstileToken(token, value)).toBeNull();
  });
});

describe("resolveTurnstileFingerprint", () => {
  it("uses the dedicated server-only key", () => {
    vi.stubEnv("TURNSTILE_REPLAY_HMAC_SECRET", key);
    vi.stubEnv("RATE_LIMIT_HMAC_SECRET", "04".repeat(32));
    vi.stubEnv("LEAD_TEST_TOKEN", "05".repeat(32));
    vi.stubEnv("SUPABASE_SECRET_KEY", "fictional-supabase-secret");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "fictional-turnstile-secret");
    expect(resolveTurnstileFingerprint(token)).toBe(fingerprintTurnstileToken(token, key));
  });
  it.each([undefined, "", "invalid"])("fails closed for missing or malformed key", value => {
    vi.stubEnv("TURNSTILE_REPLAY_HMAC_SECRET", value);
    expect(resolveTurnstileFingerprint(token)).toBeNull();
  });
  it.each(["RATE_LIMIT_HMAC_SECRET", "LEAD_TEST_TOKEN", "SUPABASE_SECRET_KEY", "TURNSTILE_SECRET_KEY"])("rejects key reuse with %s", name => {
    vi.stubEnv("TURNSTILE_REPLAY_HMAC_SECRET", key);
    vi.stubEnv(name, key);
    expect(resolveTurnstileFingerprint(token)).toBeNull();
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { normalizeClientIp } from "./client-ip";
import { hashClientIp, resolveClientHash } from "./client-identity";

const secret = "01".repeat(32);
afterEach(() => vi.unstubAllEnvs());

describe("normalizeClientIp", () => {
  it.each([
    ["192.0.2.1", "192.0.2.1"],
    [" 192.0.2.1 ", "192.0.2.1"],
    ["2001:0DB8:0:0:0:0:0:1", "2001:db8::1"],
    ["::FFFF:192.0.2.1", "192.0.2.1"],
    ["0:0:0:0:0:ffff:c000:0201", "192.0.2.1"],
    ["::1", "::1"],
    ["::", "::"],
  ])("normalizes %s", (input, expected) => {
    expect(normalizeClientIp(input)).toBe(expected);
  });
  it.each(["", "unknown", "192.0.2.1, 192.0.2.2", "192.0.2.1:80",
    "[::1]", "fe80::1%eth0", "192.000.2.1", "256.1.1.1", "https://192.0.2.1",
    "2001:::1", "1".repeat(65)])("rejects invalid %s", (input) => {
    expect(normalizeClientIp(input)).toBeNull();
  });
});

describe("hashClientIp", () => {
  it("matches a fixed HMAC test vector", () => {
    expect(hashClientIp("192.0.2.1", secret)).toBe(
      "1297906db0a598c4582978992b67ed87ee9834f50beb3fc6af8384e8d72047bd"
    );
  });
  it("collapses mapped and equivalent IPv6 identities", () => {
    expect(hashClientIp("::ffff:c000:201", secret)).toBe(hashClientIp("192.0.2.1", secret));
    expect(hashClientIp("2001:0DB8::1", secret)).toBe(hashClientIp("2001:db8:0:0::1", secret));
  });
  it("separates distinct addresses and keys", () => {
    const hash = hashClientIp("192.0.2.1", secret);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toBe(hashClientIp("192.0.2.2", secret));
    expect(hash).not.toBe(hashClientIp("192.0.2.1", "02".repeat(32)));
  });
  it.each([undefined, "", "a".repeat(63), "g".repeat(64), "A".repeat(64)])("rejects invalid secret", (key) => {
    expect(hashClientIp("192.0.2.1", key)).toBeNull();
  });
  it("rejects invalid IP", () => expect(hashClientIp("invalid", secret)).toBeNull());
});

describe("resolveClientHash", () => {
  const token = "ab".repeat(32);
  function configure() {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("LEAD_INTEGRATION_TEST_MODE", "true");
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:15421");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://127.0.0.1:3000");
    vi.stubEnv("LEAD_TEST_TOKEN", token);
    vi.stubEnv("RATE_LIMIT_HMAC_SECRET", secret);
  }
  function request(value = token) {
    return new Request("http://127.0.0.1:3000/api/waitlist", {
      headers: { "x-taskflow-test-token": value, "x-forwarded-for": "192.0.2.2",
        "x-real-ip": "192.0.2.3", "cf-connecting-ip": "192.0.2.4" },
    });
  }
  it("ignores spoofable headers in isolated test mode", () => {
    configure();
    expect(resolveClientHash(request())).toBe(hashClientIp("127.0.0.1", secret));
  });
  it("rejects wrong token", () => {
    configure();
    expect(resolveClientHash(request("cd".repeat(32)))).toBeNull();
  });
  it.each([
    ["NODE_ENV", "production"],
    ["LEAD_INTEGRATION_TEST_MODE", "false"],
    ["SUPABASE_URL", "https://example.supabase.co"],
    ["NEXT_PUBLIC_SITE_URL", "https://example.invalid"],
    ["RATE_LIMIT_HMAC_SECRET", ""],
  ] as const)("fails closed for %s", (key, value) => {
    configure();
    vi.stubEnv(key, value);
    expect(resolveClientHash(request())).toBeNull();
  });
});

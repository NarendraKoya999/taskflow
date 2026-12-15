import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { createDiagnosticFingerprint, isDiagnosticChallenge } from "./diagnostic-fingerprint";
import { hashClientIp } from "./client-identity";

const ip = "192.0.2.1";
const challenge = "01".repeat(32);
const secret = "ab".repeat(32);

describe("diagnostic fingerprint", () => {
  it("matches an independently computed HMAC-SHA256 vector", () => {
    expect(createDiagnosticFingerprint(ip, challenge, secret)).toBe(
      "4c41bb74bf06b4da0c46a6485921b05855f908987e58140125a85a231b295e90"
    );
  });
  it("is stable only for the same inputs", () => {
    const fingerprint = createDiagnosticFingerprint(ip, challenge, secret);
    expect(fingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(createDiagnosticFingerprint(ip, challenge, secret)).toBe(fingerprint);
    expect(createDiagnosticFingerprint(ip, "02".repeat(32), secret)).not.toBe(fingerprint);
    expect(createDiagnosticFingerprint("192.0.2.2", challenge, secret)).not.toBe(fingerprint);
    expect(createDiagnosticFingerprint(ip, challenge, "cd".repeat(32))).not.toBe(fingerprint);
  });
  it("uses a separate namespace from existing client rate limiting", () => {
    expect(createDiagnosticFingerprint(ip, challenge, secret)).not.toBe(hashClientIp(ip, secret));
  });
  it.each(["::ffff:192.0.2.1", "0:0:0:0:0:ffff:c000:0201"])(
    "normalizes mapped IPv4 %s", value => {
      expect(createDiagnosticFingerprint(value, challenge, secret)).toBe(
        createDiagnosticFingerprint(ip, challenge, secret)
      );
    });
  it("normalizes equivalent IPv6 addresses", () => {
    expect(createDiagnosticFingerprint("2001:0DB8:0:0:0:0:0:1", challenge, secret)).toBe(
      createDiagnosticFingerprint("2001:db8::1", challenge, secret)
    );
    expect(createDiagnosticFingerprint("2001:db8::1", challenge, secret)).toMatch(/^[a-f0-9]{64}$/);
  });
  it("accepts canonical challenge format without claiming to verify entropy", () => {
    expect(isDiagnosticChallenge(challenge)).toBe(true);
  });
  it.each([undefined, null, 42, {}, ["01".repeat(32)], "", "a".repeat(63),
    "a".repeat(65), "A".repeat(64), "g".repeat(64), challenge + "\n",
    " " + challenge, challenge + "," + challenge])("rejects malformed challenge %j", value => {
    expect(isDiagnosticChallenge(value)).toBe(false);
    expect(createDiagnosticFingerprint(ip, value, secret)).toBeNull();
  });
  it.each([undefined, null, 42, {}, "", "a".repeat(63), "a".repeat(65),
    "A".repeat(64), "g".repeat(64), secret + "\n", " " + secret])(
    "rejects malformed secret %j", value => {
      expect(createDiagnosticFingerprint(ip, challenge, value)).toBeNull();
    });
  it.each([undefined, null, 42, {}, "", "unknown", " " + ip, ip + "\n",
    ip + ":80", ip + ", 192.0.2.2", "[::1]", "fe80::1%eth0",
    "0.0.0.0", "::", "::ffff:0.0.0.0", "1".repeat(65)])(
    "rejects invalid IP %j", value => {
      expect(createDiagnosticFingerprint(value, challenge, secret)).toBeNull();
    });
});

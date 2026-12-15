import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { authorizeDiagnostic } from "./diagnostic-auth";

const now = Date.parse("2026-12-15T12:00:00.000Z");
const expiry = (delta: number) => new Date(now + delta).toISOString();
const origin = "https://taskflow-test.example.invalid";
const token = "ab".repeat(32);
const hmac = "cd".repeat(32);
const flags = [
  "LEAD_SUBMISSIONS_ENABLED", "LEAD_INTEGRATION_TEST_MODE",
  "NEXT_PUBLIC_LEAD_FORM_TEST_MODE", "NEXT_PUBLIC_TURNSTILE_WIDGET_TEST_MODE",
  "TURNSTILE_TEST_MODE",
] as const;
const credentials = [
  "SUPABASE_URL", "SUPABASE_SECRET_KEY", "TURNSTILE_SECRET_KEY",
  "NEXT_PUBLIC_TURNSTILE_SITE_KEY", "LEAD_TEST_TOKEN",
  "RATE_LIMIT_HMAC_SECRET", "TURNSTILE_REPLAY_HMAC_SECRET",
] as const;

function request(auth: string | null = token, source: string | null = origin, method = "POST") {
  const headers = new Headers();
  if (auth !== null) headers.set("x-taskflow-diagnostic-token", auth);
  if (source !== null) headers.set("origin", source);
  return new Request(origin + "/api/internal/client-context-check", { method, headers });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  vi.stubEnv("TASKFLOW_DIAGNOSTIC_EXPIRES_AT", expiry(3600000));
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("TASKFLOW_DIAGNOSTIC_ENABLED", "true");
  vi.stubEnv("TASKFLOW_DIAGNOSTIC_ORIGIN", origin);
  vi.stubEnv("TASKFLOW_DIAGNOSTIC_AUTH_TOKEN", token);
  vi.stubEnv("TASKFLOW_DIAGNOSTIC_HMAC_SECRET", hmac);
  for (const key of flags) vi.stubEnv(key, "false");
  for (const key of credentials) vi.stubEnv(key, undefined);
});
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("diagnostic authorization", () => {
  it("accepts only valid configuration and authenticated POST", () => {
    expect(authorizeDiagnostic(request())).toEqual({ ok: true, hmacSecret: hmac, expiresAt: now + 3600000 });
  });
  it.each(["false", "", "TRUE", "1", undefined])("rejects activation %s", value => {
    vi.stubEnv("TASKFLOW_DIAGNOSTIC_ENABLED", value);
    expect(authorizeDiagnostic(request())).toEqual({ ok: false, status: 404 });
  });
  it.each(["development", "test"] as const)("rejects runtime %s", value => {
    vi.stubEnv("NODE_ENV", value);
    expect(authorizeDiagnostic(request())).toEqual({ ok: false, status: 404 });
  });
  it.each(flags)("requires explicit false for %s", key => {
    for (const value of ["true", "", "FALSE", undefined]) {
      vi.stubEnv(key, value);
      expect(authorizeDiagnostic(request())).toEqual({ ok: false, status: 404 });
    }
  });
  it.each(credentials)("rejects configured credential %s including reuse", key => {
    for (const value of ["other-value", token, hmac]) {
      vi.stubEnv(key, value);
      expect(authorizeDiagnostic(request())).toEqual({ ok: false, status: 404 });
    }
  });
  it("allows empty provider placeholders", () => {
    for (const key of credentials) vi.stubEnv(key, "");
    expect(authorizeDiagnostic(request()).ok).toBe(true);
  });
  it.each(["", undefined, "http://taskflow-test.example.invalid", origin + "/", origin + "/path",
    origin + "?a=1", origin + "#hash", "https://user:pass@taskflow-test.example.invalid",
    "https://TASKFLOW-test.example.invalid", origin + ":443", "null", "not a url"])(
    "rejects noncanonical configured origin %s", value => {
      vi.stubEnv("TASKFLOW_DIAGNOSTIC_ORIGIN", value);
      expect(authorizeDiagnostic(request())).toEqual({ ok: false, status: 404 });
    });
  it.each(["TASKFLOW_DIAGNOSTIC_AUTH_TOKEN", "TASKFLOW_DIAGNOSTIC_HMAC_SECRET"] as const)(
    "rejects malformed configured secret %s", key => {
      for (const value of ["", undefined, "a".repeat(63), "a".repeat(65), "A".repeat(64), "g".repeat(64), token + "\n"]) {
        vi.stubEnv(key, value);
        expect(authorizeDiagnostic(request())).toEqual({ ok: false, status: 404 });
      }
    });
  it("rejects identical diagnostic secrets", () => {
    vi.stubEnv("TASKFLOW_DIAGNOSTIC_HMAC_SECRET", token);
    expect(authorizeDiagnostic(request())).toEqual({ ok: false, status: 404 });
  });
  it.each([null, "", "a".repeat(63), "a".repeat(65), "A".repeat(64), "g".repeat(64),
    "ef".repeat(32), token + ", " + token])("rejects unauthorized token", value => {
    expect(authorizeDiagnostic(request(value))).toEqual({ ok: false, status: 403 });
  });
  it.each([null, "", "null", origin + "/", "https://other.example.invalid", origin + ", " + origin])(
    "rejects unauthorized origin", value => {
      expect(authorizeDiagnostic(request(token, value))).toEqual({ ok: false, status: 403 });
    });
  it.each(["GET", "HEAD", "PUT", "DELETE", "OPTIONS"])("rejects method %s", method => {
    expect(authorizeDiagnostic(request(token, origin, method))).toEqual({ ok: false, status: 405 });
  });
  it("does not accept forwarded origin or alternate authentication headers", () => {
    const req = request(null, null);
    req.headers.set("x-forwarded-host", "taskflow-test.example.invalid");
    req.headers.set("x-forwarded-proto", "https");
    req.headers.set("authorization", "Bearer " + token);
    req.headers.set("x-taskflow-test-token", token);
    expect(authorizeDiagnostic(req)).toEqual({ ok: false, status: 403 });
  });
  it("rechecks activation and credentials on every request", () => {
    expect(authorizeDiagnostic(request()).ok).toBe(true);
    vi.stubEnv("TASKFLOW_DIAGNOSTIC_ENABLED", "false");
    expect(authorizeDiagnostic(request()).ok).toBe(false);
  });
});

describe("diagnostic credential deadline", () => {
  it.each([undefined, "", " ", "2026-12-15T12:30:00Z",
    "2026-12-15T12:30:00.00Z", "2026-12-15T12:30:00.0000Z",
    "2026-12-15T12:30:00.000z", "2026-12-15t12:30:00.000Z",
    "2026-12-15T12:30:00.000+00:00", "2026-12-15T18:00:00.000+05:30",
    "2026-12-15", "1797337800000", "2026-02-30T12:30:00.000Z",
    "2026-13-15T12:30:00.000Z", "2026-12-15T24:00:00.000Z",
    "2026-12-15T12:60:00.000Z", "2026-12-15T12:30:60.000Z",
    "2026-12-15T12:30:00.000Z\n", " 2026-12-15T12:30:00.000Z",
    "+002026-12-15T12:30:00.000Z",
  ])("rejects missing or noncanonical UTC expiration %j", value => {
    vi.stubEnv("TASKFLOW_DIAGNOSTIC_EXPIRES_AT", value);
    expect(authorizeDiagnostic(request())).toEqual({ ok: false, status: 404 });
  });
  it.each([-3600000, -1, 0, 3600001, 7200000])("rejects remaining lifetime %i ms", delta => {
    vi.stubEnv("TASKFLOW_DIAGNOSTIC_EXPIRES_AT", expiry(delta));
    expect(authorizeDiagnostic(request())).toEqual({ ok: false, status: 404 });
  });
  it.each([1, 1000, 3599999, 3600000])("accepts remaining lifetime %i ms", delta => {
    vi.stubEnv("TASKFLOW_DIAGNOSTIC_EXPIRES_AT", expiry(delta));
    expect(authorizeDiagnostic(request())).toEqual({ ok: true, hmacSecret: hmac, expiresAt: now + delta });
  });
  it("rechecks the absolute deadline on every request", () => {
    vi.stubEnv("TASKFLOW_DIAGNOSTIC_EXPIRES_AT", expiry(1000));
    expect(authorizeDiagnostic(request()).ok).toBe(true);
    vi.setSystemTime(now + 999);
    expect(authorizeDiagnostic(request()).ok).toBe(true);
    vi.setSystemTime(now + 1000);
    expect(authorizeDiagnostic(request())).toEqual({ ok: false, status: 404 });
    vi.setSystemTime(now + 1001);
    expect(authorizeDiagnostic(request())).toEqual({ ok: false, status: 404 });
  });
  it("does not accept a caller-supplied expiration header", () => {
    vi.stubEnv("TASKFLOW_DIAGNOSTIC_EXPIRES_AT", undefined);
    const req = request();
    req.headers.set("x-taskflow-diagnostic-expires-at", expiry(1000));
    expect(authorizeDiagnostic(req)).toEqual({ ok: false, status: 404 });
  });
});

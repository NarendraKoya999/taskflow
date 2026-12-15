import { AsyncLocalStorage } from "node:async_hooks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@netlify/functions", () => ({ getContext: vi.fn() }));
import { getContext } from "@netlify/functions";
import { createDiagnosticFingerprint } from "@/lib/security/diagnostic-fingerprint";
import { POST, GET, HEAD, OPTIONS } from "./route";

const now = Date.parse("2026-12-15T12:00:00.000Z");
const expiry = (delta: number) => new Date(now + delta).toISOString();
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
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  vi.stubEnv("TASKFLOW_DIAGNOSTIC_EXPIRES_AT", expiry(3600000));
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
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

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

describe("adversarial diagnostic requests", () => {
  it.each(["x-forwarded-for", "x-real-ip", "x-nf-client-connection-ip",
    "cf-connecting-ip", "forwarded", "x-forwarded-host", "x-forwarded-proto"])(
    "ignores caller header %s", async header => {
      const request = req();
      request.headers.set(header, "192.0.2.99");
      const response = await POST(request);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        ok: true, family: 4, fingerprint: createDiagnosticFingerprint(ip, challenge, secret),
      });
    });
  it("ignores combined and duplicate forwarding headers", async () => {
    const request = req();
    for (const header of ["x-forwarded-for", "x-real-ip", "x-nf-client-connection-ip",
      "cf-connecting-ip", "forwarded"]) {
      request.headers.append(header, "192.0.2.99");
      request.headers.append(header, "192.0.2.98");
    }
    const response = await POST(request);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true, family: 4, fingerprint: createDiagnosticFingerprint(ip, challenge, secret),
    });
  });
  it("does not fall back to spoofed headers when context is absent", async () => {
    sdk.mockImplementation(() => { throw new Error("synthetic unavailable context"); });
    const request = req();
    request.headers.set("x-nf-client-connection-ip", ip);
    request.headers.set("x-forwarded-for", ip);
    const response = await POST(request);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false });
  });
  it.each(["missing-token", "duplicate-token", "missing-origin", "duplicate-origin", "wrong-origin"])(
    "rejects %s before body or context", async scenario => {
      const request = req();
      if (scenario === "missing-token") request.headers.delete("x-taskflow-diagnostic-token");
      if (scenario === "duplicate-token") request.headers.append("x-taskflow-diagnostic-token", token);
      if (scenario === "missing-origin") request.headers.delete("origin");
      if (scenario === "duplicate-origin") request.headers.append("origin", origin);
      if (scenario === "wrong-origin") request.headers.set("origin", "https://other.example.invalid");
      const response = await POST(request);
      expect(response.status).toBe(403);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toEqual({ ok: false });
      expect(request.bodyUsed).toBe(false);
      expect(sdk).not.toHaveBeenCalled();
    });
  it.each([path + "?ip=192.0.2.99", path + "/extra", path + "#fragment"])(
    "rejects unintended URL %s", async suffix => {
      expect((await POST(req(undefined, token, origin + suffix))).status).toBe(403);
      expect(sdk).not.toHaveBeenCalled();
    });
  it.each([
    ["TASKFLOW_DIAGNOSTIC_ENABLED", "false", 404],
    ["TASKFLOW_DIAGNOSTIC_EXPIRES_AT", "", 404],
    ["TASKFLOW_DIAGNOSTIC_EXPIRES_AT", expiry(1000), 404],
    ["TASKFLOW_DIAGNOSTIC_AUTH_TOKEN", "ef".repeat(32), 403],
    ["TASKFLOW_DIAGNOSTIC_HMAC_SECRET", "ef".repeat(32), 403],
    ["TASKFLOW_DIAGNOSTIC_ORIGIN", "https://other.example.invalid", 403],
    ["LEAD_SUBMISSIONS_ENABLED", "true", 404],
    ["SUPABASE_SECRET_KEY", "synthetic-provider-key", 404],
  ] as const)("rejects configuration change during body read: %s", async (key, value, status) => {
    let streamController!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) { streamController = controller; },
    });
    const init: RequestInit & { duplex: "half" } = {
      method: "POST", body: stream, duplex: "half",
      headers: { origin, "content-type": "application/json", "x-taskflow-diagnostic-token": token },
    };
    const pending = POST(new Request(origin + path, init));
    vi.stubEnv(key, value);
    streamController.enqueue(new TextEncoder().encode(JSON.stringify({ challenge })));
    streamController.close();
    const response = await pending;
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ ok: false });
    expect(sdk).not.toHaveBeenCalled();
  });
  it("keeps synthetic concurrent contexts separate across asynchronous body reads", async () => {
    const storage = new AsyncLocalStorage<string>();
    sdk.mockImplementation(() => ({ ip: storage.getStore() }) as ReturnType<typeof getContext>);
    const addresses = ["192.0.2.1", "192.0.2.2", "2001:db8::1", "2001:db8::2"];
    const responses = await Promise.all(addresses.map(address => storage.run(address, async () => {
      const response = await POST(req());
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      return response.json();
    })));
    expect(responses).toEqual(addresses.map(address => ({
      ok: true, family: address.includes(":") ? 6 : 4,
      fingerprint: createDiagnosticFingerprint(address, challenge, secret),
    })));
    expect(new Set(responses.map(result => result.fingerprint)).size).toBe(addresses.length);
  });
  it("does not disclose exceptions or credentials through response or application console", async () => {
    const spies = ["log", "warn", "error", "info", "debug"].map(name =>
      vi.spyOn(console, name as "log" | "warn" | "error" | "info" | "debug").mockImplementation(() => {}));
    try {
      sdk.mockImplementation(() => { throw new Error(ip + token + secret); });
      const response = await POST(req());
      expect(response.status).toBe(503);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect(response.headers.get("referrer-policy")).toBe("no-referrer");
      expect(await response.text()).toBe('{"ok":false}');
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    } finally { for (const spy of spies) spy.mockRestore(); }
  });
});

describe("diagnostic lifetime integration", () => {
  it.each([undefined, "", expiry(0), expiry(-1), expiry(3600001)])(
    "rejects invalid deadline before body or provider access", async value => {
      vi.stubEnv("TASKFLOW_DIAGNOSTIC_EXPIRES_AT", value);
      const request = req();
      const response = await POST(request);
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toEqual({ ok: false });
      expect(request.bodyUsed).toBe(false);
      expect(sdk).not.toHaveBeenCalled();
    });
  it.each([999, 1000, 1001])("rechecks expiry after stream read at %i ms", async elapsed => {
    vi.stubEnv("TASKFLOW_DIAGNOSTIC_EXPIRES_AT", expiry(1000));
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({
      start(value) { controller = value; },
    });
    const init: RequestInit & { duplex: "half" } = {
      method: "POST", body: stream, duplex: "half",
      headers: { origin, "content-type": "application/json", "x-taskflow-diagnostic-token": token },
    };
    const pending = POST(new Request(origin + path, init));
    vi.setSystemTime(now + elapsed);
    controller.enqueue(new TextEncoder().encode(JSON.stringify({ challenge })));
    controller.close();
    const response = await pending;
    expect(response.headers.get("cache-control")).toBe("no-store");
    if (elapsed < 1000) {
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        ok: true, family: 4, fingerprint: createDiagnosticFingerprint(ip, challenge, secret),
      });
      expect(sdk).toHaveBeenCalledTimes(1);
    } else {
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ ok: false });
      expect(sdk).not.toHaveBeenCalled();
    }
  });
  it("withholds the fingerprint if the deadline passes during context extraction", async () => {
    vi.stubEnv("TASKFLOW_DIAGNOSTIC_EXPIRES_AT", expiry(1000));
    sdk.mockImplementation(() => {
      vi.setSystemTime(now + 1000);
      return { ip } as ReturnType<typeof getContext>;
    });
    const response = await POST(req());
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: false });
    expect(sdk).toHaveBeenCalledTimes(1);
  });
});

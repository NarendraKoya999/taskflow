import { AsyncLocalStorage } from "node:async_hooks";
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@netlify/functions", () => ({ getContext: vi.fn() }));

import { getContext } from "@netlify/functions";
import { readDiagnosticClientIp } from "./diagnostic-client-ip";

const sdk = vi.mocked(getContext);
// Deliberately allow malformed runtime values to test the trust boundary.
function context(value: unknown): ReturnType<typeof getContext> {
  return value as ReturnType<typeof getContext>;
}

beforeEach(() => {
  // Do not return the mock: Vitest treats returned functions as hook cleanup.
  sdk.mockReset();
});

describe("diagnostic client IP extraction", () => {
  it.each([
    ["192.0.2.1", "192.0.2.1", 4],
    ["2001:0DB8:0:0:0:0:0:1", "2001:db8::1", 6],
    ["::FFFF:192.0.2.1", "192.0.2.1", 4],
    ["0:0:0:0:0:ffff:c000:0201", "192.0.2.1", 4],
  ] as const)("normalizes %s", (raw, ip, family) => {
    sdk.mockReturnValue(context({ ip: raw }));
    expect(readDiagnosticClientIp()).toEqual({ ip, family });
    expect(sdk).toHaveBeenCalledTimes(1);
    expect(sdk).toHaveBeenCalledWith();
  });

  it.each([
    undefined, null, {}, { ip: undefined }, { ip: null },
    { ip: 123 }, { ip: true }, { ip: ["192.0.2.1"] },
    { ip: { value: "192.0.2.1" } },
  ])("rejects missing or non-string context", value => {
    sdk.mockReturnValue(context(value));
    expect(readDiagnosticClientIp()).toBeNull();
  });

  it.each([
    "", "unknown", " 192.0.2.1", "192.0.2.1 ", "192.0.2.1\n",
    "192.0.2.1, 192.0.2.2", "192.0.2.1:80", "[::1]",
    "fe80::1%eth0", "192.000.2.1", "256.1.1.1",
    "https://192.0.2.1", "2001:::1", "1".repeat(65),
    "0.0.0.0", "::", "::ffff:0.0.0.0",
  ])("rejects invalid or unspecified IP %j", ip => {
    sdk.mockReturnValue(context({ ip }));
    expect(readDiagnosticClientIp()).toBeNull();
  });

  it("rejects a thrown SDK error without logging", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      sdk.mockImplementation(() => { throw new Error("synthetic provider failure"); });
      expect(readDiagnosticClientIp()).toBeNull();
      expect(log).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
      warn.mockRestore();
    }
  });

  it("rejects a throwing context property getter", () => {
    sdk.mockReturnValue(context({ get ip() { throw new Error("synthetic getter failure"); } }));
    expect(readDiagnosticClientIp()).toBeNull();
  });

  it("does not use alternate IP fields or forwarding headers", () => {
    sdk.mockReturnValue(context({
      clientIp: "192.0.2.1", remoteAddress: "192.0.2.2",
      headers: new Headers({
        "x-forwarded-for": "192.0.2.3", "x-real-ip": "192.0.2.4",
        "x-nf-client-connection-ip": "192.0.2.5",
        "cf-connecting-ip": "192.0.2.6", forwarded: "for=192.0.2.7",
      }),
    }));
    expect(readDiagnosticClientIp()).toBeNull();
  });

  it("never retains a previous successful context", () => {
    sdk.mockReturnValueOnce(context({ ip: "192.0.2.1" }))
      .mockReturnValueOnce(context(undefined))
      .mockReturnValueOnce(context({ ip: "2001:db8::2" }));
    expect(readDiagnosticClientIp()).toEqual({ ip: "192.0.2.1", family: 4 });
    expect(readDiagnosticClientIp()).toBeNull();
    expect(readDiagnosticClientIp()).toEqual({ ip: "2001:db8::2", family: 6 });
    expect(sdk).toHaveBeenCalledTimes(3);
  });

  it("does not mix concurrent synthetic async request scopes", async () => {
    const storage = new AsyncLocalStorage<string>();
    sdk.mockImplementation(() => context({ ip: storage.getStore() }));
    const ips = ["192.0.2.1", "192.0.2.2", "2001:db8::1", "2001:db8::2"];
    const results = await Promise.all(ips.map(ip =>
      storage.run(ip, async () => {
        await Promise.resolve();
        const first = readDiagnosticClientIp();
        await new Promise<void>(resolve => setImmediate(resolve));
        return [first?.ip, readDiagnosticClientIp()?.ip];
      })
    ));
    expect(results).toEqual(ips.map(ip => [ip, ip]));
    expect(readDiagnosticClientIp()).toBeNull();
  });
});

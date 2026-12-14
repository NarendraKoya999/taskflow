import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { redeemTurnstileFingerprint } from "./turnstile-redemption";

const fingerprint = "ab".repeat(32);
const abortSignal = vi.fn<(signal: AbortSignal) => Promise<unknown>>();
const rpc = vi.fn(() => ({ abortSignal }));
const client = { rpc } as unknown as Parameters<typeof redeemTurnstileFingerprint>[0];
const signal = () => new AbortController().signal;
const unavailable = "Submissions are temporarily unavailable.";

async function expectFailure(response: Response | null, status = 503, message = unavailable) {
  expect(response).not.toBeNull();
  expect(response?.status).toBe(status);
  expect(response?.headers.get("cache-control")).toBe("no-store");
  expect(await response?.json()).toEqual({ success: false, message });
}
beforeEach(() => {
  rpc.mockClear();
  abortSignal.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe("redeemTurnstileFingerprint", () => {
  it("allows only a successful redemption and forwards the exact signal and hash", async () => {
    abortSignal.mockResolvedValue({ data: "redeemed", error: null });
    const s = signal();
    expect(await redeemTurnstileFingerprint(client, fingerprint, s)).toBeNull();
    expect(rpc).toHaveBeenCalledExactlyOnceWith("taskflow_redeem_turnstile_token", { p_token_hash: fingerprint });
    expect(abortSignal).toHaveBeenCalledExactlyOnceWith(s);
  });
  it("maps duplicate to a generic fresh-check response", async () => {
    abortSignal.mockResolvedValue({ data: "duplicate", error: null });
    await expectFailure(await redeemTurnstileFingerprint(client, fingerprint, signal()), 400, "Please complete a fresh security check.");
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it.each(["capacity", "invalid", "unavailable", "", "REDEEMED", "redeemed ", null, undefined, true, false, 1, ["redeemed"], { result: "redeemed" }])("fails closed for non-admission result %j", async data => {
    abortSignal.mockResolvedValue({ data, error: null });
    await expectFailure(await redeemTurnstileFingerprint(client, fingerprint, signal()));
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it.each([undefined, null, 42, {}, "", "a".repeat(63), "a".repeat(65), "A".repeat(64), "g".repeat(64), fingerprint + "\n", " " + fingerprint])("rejects invalid fingerprint before RPC", async value => {
    await expectFailure(await redeemTurnstileFingerprint(client, value, signal()));
    expect(rpc).not.toHaveBeenCalled();
  });
  it.each(["redeemed", "duplicate", null])("never admits an RPC error even with data %j", async data => {
    abortSignal.mockResolvedValue({ data, error: { message: "private database diagnostic", code: "XX000" } });
    await expectFailure(await redeemTurnstileFingerprint(client, fingerprint, signal()));
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("rejects a missing error field", async () => {
    abortSignal.mockResolvedValue({ data: "redeemed" });
    await expectFailure(await redeemTurnstileFingerprint(client, fingerprint, signal()));
  });
  it("fails closed if the SDK throws", async () => {
    abortSignal.mockRejectedValue(new Error("private transport diagnostic"));
    await expectFailure(await redeemTurnstileFingerprint(client, fingerprint, signal()));
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("does not call the database after cancellation", async () => {
    const controller = new AbortController();
    controller.abort();
    await expectFailure(await redeemTurnstileFingerprint(client, fingerprint, controller.signal));
    expect(rpc).not.toHaveBeenCalled();
  });
  it("does not continue if the request aborts before a successful RPC response is consumed", async () => {
    const controller = new AbortController();
    abortSignal.mockImplementationOnce(async () => {
      controller.abort();
      return { data: "redeemed", error: null };
    });
    await expectFailure(await redeemTurnstileFingerprint(client, fingerprint, controller.signal));
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("fails closed on an aborted in-flight request", async () => {
    const controller = new AbortController();
    abortSignal.mockImplementationOnce(s => new Promise((_resolve, reject) => {
      s.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    }));
    const pending = redeemTurnstileFingerprint(client, fingerprint, controller.signal);
    controller.abort();
    await expectFailure(await pending);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("does not bypass the ledger even with dummy-mode environment flags", async () => {
    vi.stubEnv("TURNSTILE_TEST_MODE", "true");
    try {
      abortSignal.mockResolvedValue({ data: "duplicate", error: null });
      await expectFailure(await redeemTurnstileFingerprint(client, fingerprint, signal()), 400, "Please complete a fresh security check.");
      expect(rpc).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

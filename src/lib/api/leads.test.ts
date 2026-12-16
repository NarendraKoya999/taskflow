import { afterEach, expect, it, vi } from "vitest";
import { submitLead } from "./leads";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each(["waitlist", "contact"] as const)("bounds a stalled %s request without a second POST", async endpoint => {
  vi.useFakeTimers();
  const send = vi.fn((_path: string, options: RequestInit) =>
    new Promise<Response>((_, reject) => {
      options.signal?.addEventListener("abort", () => reject(new Error("timeout")), { once: true });
    }));
  vi.stubGlobal("fetch", send);
  const pending = submitLead(endpoint, {}, "live");
  await vi.advanceTimersByTimeAsync(20_999);
  expect(send.mock.calls[0][1].signal?.aborted).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect((await pending).success).toBe(false);
  expect(send).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});

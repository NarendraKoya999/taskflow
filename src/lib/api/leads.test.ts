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

it("uses only the configured relay for live submissions and refuses redirects", async () => {
  const origin = "https://taskflow-submit.fixture.workers.dev";
  const send = vi.fn(async () => Response.json({ success: true }));
  vi.stubGlobal("fetch", send);
  try {
    vi.stubEnv("NEXT_PUBLIC_TASKFLOW_RELAY_ORIGIN", origin + ".invalid");
    expect((await submitLead("contact", {}, "live")).success).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_TASKFLOW_RELAY_ORIGIN", origin);
    await submitLead("contact", {}, "disabled");
    expect(send).not.toHaveBeenCalled();
    for (const action of ["contact", "waitlist"] as const) {
      expect((await submitLead(action, {}, "live")).success).toBe(true);
      expect(send).toHaveBeenCalledWith(origin + "/api/" + action,
        expect.objectContaining({ redirect: "error", credentials: "omit" }));
    }
  } finally {
    vi.unstubAllEnvs();
  }
});

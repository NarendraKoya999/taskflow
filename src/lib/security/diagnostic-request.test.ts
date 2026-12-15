import { performance } from "node:perf_hooks";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { readDiagnosticBody } from "./diagnostic-request";

const challenge = "01".repeat(32);
const valid = JSON.stringify({ challenge });
const encoder = new TextEncoder();
const url = "https://taskflow-test.example.invalid/api/internal/client-context-check";

function request(body: BodyInit | null = valid, headers: Record<string, string> = {}, signal?: AbortSignal) {
  const init: RequestInit & { duplex: "half" } = {
    method: "POST", body, headers: { "content-type": "application/json", ...headers },
    signal, duplex: "half",
  };
  return new Request(url, init);
}
function chunks(...parts: Uint8Array[]) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const part of parts) controller.enqueue(part);
      controller.close();
    },
  });
}
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe("diagnostic request boundaries", () => {
  it.each([511, 512])("accepts %i actual bytes across chunks", async size => {
    const data = encoder.encode(valid.padEnd(size, " "));
    const req = request(chunks(data.slice(0, 20), data.slice(20)), { "content-length": String(size) });
    expect(await readDiagnosticBody(req)).toEqual({ ok: true, challenge });
    expect(req.body?.locked).toBe(false);
  });
  it.each([undefined, "512"] as const)("rejects 513 streamed bytes despite missing or false length", async length => {
    const headers: Record<string, string> = length === undefined ? {} : { "content-length": length };
    const req = request(chunks(encoder.encode(valid.padEnd(512, " ")), encoder.encode(" ")), headers);
    expect(await readDiagnosticBody(req)).toEqual({ ok: false, status: 413 });
    expect(req.body?.locked).toBe(false);
  });
  it("accepts missing content length", async () => {
    expect(await readDiagnosticBody(request())).toEqual({ ok: true, challenge });
  });
  it.each(["", "-1", "1.5", "1e2", "80, 80", "NaN"])("rejects malformed length %j", async length => {
    expect(await readDiagnosticBody(request(valid, { "content-length": length }))).toEqual({ ok: false, status: 400 });
  });
  it.each(["513", "999999999999999999999"])("rejects excessive declared length %s before consuming body", async length => {
    const req = request(valid, { "content-length": length });
    expect(await readDiagnosticBody(req)).toEqual({ ok: false, status: 413 });
    expect(req.bodyUsed).toBe(false);
  });
  it.each(["0", String(valid.length - 1), String(valid.length + 1)])("rejects mismatched length %s", async length => {
    expect(await readDiagnosticBody(request(valid, { "content-length": length }))).toEqual({ ok: false, status: 400 });
  });
  it.each(["text/plain", "application/x-www-form-urlencoded", "", "application/json, text/plain"])("rejects media %j", async media => {
    expect(await readDiagnosticBody(request(valid, { "content-type": media }))).toEqual({ ok: false, status: 415 });
  });
  it.each(["gzip", "br", "identity, gzip", ""])("rejects encoding %j", async encoding => {
    expect(await readDiagnosticBody(request(valid, { "content-encoding": encoding }))).toEqual({ ok: false, status: 415 });
  });
  it("accepts JSON with UTF-8 parameter and identity encoding", async () => {
    expect(await readDiagnosticBody(request(valid, {
      "content-type": "application/json; charset=utf-8", "content-encoding": "identity",
    }))).toEqual({ ok: true, challenge });
  });
  it.each([
    "", "null", "[]", "{}", '{"challenge":42}', '{"challenge":null}',
    '{"challenge":"' + challenge + '","challenge":"' + challenge + '"}',
    '{"\\u0063hallenge":"' + challenge + '"}',
    '{"challenge":"\\u0030' + challenge.slice(1) + '"}',
    '{"challenge":"' + challenge + '","ip":"192.0.2.1"}',
    '{"challenge":"' + challenge + '","__proto__":{}}',
    valid + "{}", "\uFEFF" + valid, valid + "\u2028", valid + "\u0000",
  ])("rejects noncanonical or malformed JSON %j", async body => {
    expect(await readDiagnosticBody(request(body))).toEqual({ ok: false, status: 400 });
  });
  it.each([new Uint8Array([0xff]), new Uint8Array([0xc3]), new Uint8Array([0xed, 0xa0, 0x80])])(
    "rejects invalid UTF-8", async data => {
      expect(await readDiagnosticBody(request(chunks(data)))).toEqual({ ok: false, status: 400 });
    });
  it("rejects absent, consumed and locked bodies", async () => {
    expect(await readDiagnosticBody(request(null))).toEqual({ ok: false, status: 400 });
    const consumed = request();
    await consumed.text();
    expect(await readDiagnosticBody(consumed)).toEqual({ ok: false, status: 400 });
    const locked = request();
    const reader = locked.body!.getReader();
    try {
      expect(await readDiagnosticBody(locked)).toEqual({ ok: false, status: 400 });
    } finally { reader.releaseLock(); }
  });
  it("rejects an already aborted request", async () => {
    const controller = new AbortController();
    controller.abort();
    expect(await readDiagnosticBody(request(valid, {}, controller.signal))).toEqual({ ok: false, status: 400 });
  });
  it("cancels a stalled stream at the two-second deadline without awaiting cancellation", async () => {
    vi.useFakeTimers();
    const cancel = vi.fn(() => new Promise<void>(() => {}));
    const req = request(new ReadableStream<Uint8Array>({ cancel }));
    const pending = readDiagnosticBody(req);
    let settled = false;
    void pending.then(() => { settled = true; });
    await vi.advanceTimersByTimeAsync(1999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual({ ok: false, status: 408 });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(req.body?.locked).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("cancels an in-progress read on abort", async () => {
    const controller = new AbortController();
    const cancel = vi.fn();
    const req = request(new ReadableStream<Uint8Array>({ cancel }), {}, controller.signal);
    const pending = readDiagnosticBody(req);
    controller.abort();
    expect(await pending).toEqual({ ok: false, status: 400 });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(req.body?.locked).toBe(false);
  });
  it("rejects a stream error without exposing its message", async () => {
    const req = request(new ReadableStream<Uint8Array>({
      pull(controller) { controller.error(new Error("synthetic stream error")); },
    }));
    expect(await readDiagnosticBody(req)).toEqual({ ok: false, status: 400 });
    expect(req.body?.locked).toBe(false);
  });
});


describe("diagnostic streaming robustness", () => {
  it.each([0, 1, 512])("rejects empty chunks at byte position %i", async position => {
    const data = encoder.encode(valid.padEnd(512, " "));
    const req = request(chunks(...(position ? [data.slice(0, position)] : []),
      new Uint8Array(0), data.slice(position)));
    expect(await readDiagnosticBody(req)).toEqual({ ok: false, status: 400 });
    expect(req.body?.locked).toBe(false);
  });
  it("stops an endless empty-chunk producer without waiting for the deadline", async () => {
    let pulls = 0;
    const cancel = vi.fn();
    const req = request(new ReadableStream<Uint8Array>({
      pull(controller) { pulls++; controller.enqueue(new Uint8Array(0)); },
      cancel,
    }));
    expect(await readDiagnosticBody(req)).toEqual({ ok: false, status: 400 });
    expect(pulls).toBeLessThanOrEqual(3);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(req.body?.locked).toBe(false);
  });
  it("accepts all 512 bytes fragmented into individual chunks plus EOF", async () => {
    const data = encoder.encode(valid.padEnd(512, " "));
    const req = request(chunks(...Array.from(data, byte => new Uint8Array([byte]))));
    expect(await readDiagnosticBody(req)).toEqual({ ok: true, challenge });
    expect(req.body?.locked).toBe(false);
  });
  it("rejects the 513th one-byte chunk with 413", async () => {
    const data = encoder.encode(valid.padEnd(513, " "));
    const req = request(chunks(...Array.from(data, byte => new Uint8Array([byte]))));
    expect(await readDiagnosticBody(req)).toEqual({ ok: false, status: 413 });
    expect(req.body?.locked).toBe(false);
  });
  it("rejects non-byte chunks even if supplied by a malformed stream adapter", async () => {
    const req = request(new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue("not bytes" as unknown as Uint8Array); controller.close(); },
    }));
    expect(await readDiagnosticBody(req)).toEqual({ ok: false, status: 400 });
    expect(req.body?.locked).toBe(false);
  });
  it("checks monotonic deadline even when timeout callback cannot run", async () => {
    const clock = vi.spyOn(performance, "now").mockReturnValue(0);
    const cancel = vi.fn();
    const req = request(new ReadableStream<Uint8Array>({
      pull(controller) { clock.mockReturnValue(2000); controller.enqueue(encoder.encode(valid)); },
      cancel,
    }));
    expect(await readDiagnosticBody(req)).toEqual({ ok: false, status: 408 });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(req.body?.locked).toBe(false);
  });
  it("does not await a never-settling cancellation after empty chunk", async () => {
    const cancel = vi.fn(() => new Promise<void>(() => {}));
    const req = request(new ReadableStream<Uint8Array>({
      pull(controller) { controller.enqueue(new Uint8Array(0)); },
      cancel,
    }));
    expect(await readDiagnosticBody(req)).toEqual({ ok: false, status: 400 });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(req.body?.locked).toBe(false);
  });
  it("absorbs cancellation rejection without leaking its message", async () => {
    const cancel = vi.fn(() => Promise.reject(new Error("synthetic cancellation error")));
    const req = request(new ReadableStream<Uint8Array>({
      pull(controller) { controller.enqueue(new Uint8Array(0)); },
      cancel,
    }));
    expect(await readDiagnosticBody(req)).toEqual({ ok: false, status: 400 });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(req.body?.locked).toBe(false);
  });
  it("does not cancel a successfully completed stream and clears the deadline", async () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    const req = request(new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(encoder.encode(valid)); controller.close(); },
      cancel,
    }));
    expect(await readDiagnosticBody(req)).toEqual({ ok: true, challenge });
    expect(cancel).not.toHaveBeenCalled();
    expect(req.body?.locked).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("removes abort listener and cancels at most once after a timeout", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const cancel = vi.fn();
    const req = request(new ReadableStream<Uint8Array>({ cancel }), {}, controller.signal);
    const remove = vi.spyOn(req.signal, "removeEventListener");
    const pending = readDiagnosticBody(req);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await pending).toEqual({ ok: false, status: 408 });
    controller.abort();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith("abort", expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
    expect(req.body?.locked).toBe(false);
  });
});

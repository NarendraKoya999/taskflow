import "server-only";
import { performance } from "node:perf_hooks";
import { isDiagnosticChallenge } from "./diagnostic-fingerprint";

const MAX_BYTES = 512;
const TIMEOUT_MS = 2000;
// Preserve even one-byte fragmentation of the entire permitted body, plus EOF.
const MAX_READS = MAX_BYTES + 1;
type BodyFailure = 400 | 408 | 413 | 415;
type BodyResult = { ok: true; challenge: string } | { ok: false; status: BodyFailure };
const fail = (status: BodyFailure): BodyResult => ({ ok: false, status });

/** Accept only a single challenge field; reject duplicates and extra properties. */
export async function readDiagnosticBody(request: Request): Promise<BodyResult> {
  if (request.signal.aborted) return fail(400);
  const media = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (media !== "application/json") return fail(415);
  const encoding = request.headers.get("content-encoding");
  if (encoding !== null && encoding.toLowerCase() !== "identity") return fail(415);
  const length = request.headers.get("content-length");
  if (length !== null) {
    if (!/^[0-9]+$/.test(length)) return fail(400);
    if (Number(length) > MAX_BYTES) return fail(413);
  }
  if (!request.body || request.bodyUsed || request.body.locked) return fail(400);

  const deadline = performance.now() + TIMEOUT_MS;
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  let bytes = 0;
  let body = "";
  let reads = 0;
  let stopped: BodyFailure | undefined;
  let complete = false;
  let cancelled = false;
  const cancel = () => {
    if (cancelled || complete) return;
    cancelled = true;
    // WHATWG cancellation settles pending reads even if the source's cancel
    // promise never resolves. Never await that promise.
    void reader.cancel().catch(() => undefined);
  };
  const stop = (status: BodyFailure) => {
    if (stopped !== undefined) return;
    stopped = status;
    cancel();
  };
  const checkDeadline = () => {
    if (request.signal.aborted) stop(400);
    else if (performance.now() >= deadline) stop(408);
  };
  const onAbort = () => stop(400);
  const timer = setTimeout(() => stop(408), TIMEOUT_MS);
  request.signal.addEventListener("abort", onAbort, { once: true });

  try {
    while (true) {
      checkDeadline();
      if (stopped !== undefined) return fail(stopped);
      if (++reads > MAX_READS) return fail(400);
      // One pending read only; no repeated Promise.race subscriptions to a
      // shared unresolved promise. Cancellation unblocks a stalled read.
      const result = await reader.read();
      checkDeadline();
      if (stopped !== undefined) return fail(stopped);
      if (result.done) {
        complete = true;
        break;
      }
      // A zero-byte chunk makes no progress. Reject rather than allow an
      // unbounded microtask loop that can starve the timeout callback.
      if (!(result.value instanceof Uint8Array) || result.value.byteLength === 0) return fail(400);
      bytes += result.value.byteLength;
      if (bytes > MAX_BYTES) return fail(413);
      body += decoder.decode(result.value, { stream: true });
    }
    body += decoder.decode();
    if (length !== null && Number(length) !== bytes) return fail(400);

    // Restricted JSON grammar: one literal key and a canonical hex value.
    // No escaped keys, duplicate fields, nested data, or caller-supplied IP.
    const match = /^[\x20\t\r\n]*\{[\x20\t\r\n]*"challenge"[\x20\t\r\n]*:[\x20\t\r\n]*"([a-f0-9]{64})"[\x20\t\r\n]*\}[\x20\t\r\n]*$/.exec(body);
    if (!match || match[0].length !== body.length || !isDiagnosticChallenge(match[1])) return fail(400);
    checkDeadline();
    if (stopped !== undefined) return fail(stopped);
    return { ok: true, challenge: match[1] };
  } catch {
    return fail(stopped ?? 400);
  } finally {
    clearTimeout(timer);
    request.signal.removeEventListener("abort", onAbort);
    cancel();
    reader.releaseLock();
  }
}

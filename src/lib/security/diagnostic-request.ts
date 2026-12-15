import "server-only";
import { isDiagnosticChallenge } from "./diagnostic-fingerprint";

const MAX_BYTES = 512;
const TIMEOUT_MS = 2000;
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

  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  let bytes = 0;
  let body = "";
  let stopped: BodyFailure | undefined;
  let interrupt: (result: BodyResult) => void = () => {};
  const interruption = new Promise<BodyResult>(resolve => { interrupt = resolve; });
  const stop = (status: BodyFailure) => {
    if (stopped !== undefined) return;
    stopped = status;
    interrupt(fail(status));
    void reader.cancel().catch(() => undefined);
  };
  const onAbort = () => stop(400);
  const timer = setTimeout(() => stop(408), TIMEOUT_MS);
  request.signal.addEventListener("abort", onAbort, { once: true });
  if (request.signal.aborted) onAbort();

  try {
    while (true) {
      if (stopped !== undefined) return fail(stopped);
      const result = await Promise.race([reader.read(), interruption]);
      if (stopped !== undefined) return fail(stopped);
      if ("ok" in result) return result;
      if (result.done) break;
      bytes += result.value.byteLength;
      if (bytes > MAX_BYTES) {
        stop(413);
        return fail(413);
      }
      body += decoder.decode(result.value, { stream: true });
    }
    body += decoder.decode();
    if (length !== null && Number(length) !== bytes) return fail(400);

    // Restricted JSON grammar: one literal key and a canonical hex value.
    // No escaped keys, duplicate fields, nested data, or caller-supplied IP.
    const match = /^[\x20\t\r\n]*\{[\x20\t\r\n]*"challenge"[\x20\t\r\n]*:[\x20\t\r\n]*"([a-f0-9]{64})"[\x20\t\r\n]*\}[\x20\t\r\n]*$/.exec(body);
    if (!match || match[0].length !== body.length || !isDiagnosticChallenge(match[1])) return fail(400);
    return { ok: true, challenge: match[1] };
  } catch {
    return fail(stopped ?? 400);
  } finally {
    clearTimeout(timer);
    request.signal.removeEventListener("abort", onAbort);
    // Cancellation may itself be slow; never await an untrusted stream's cancel.
    if (stopped === undefined && bytes <= MAX_BYTES) {
      void reader.cancel().catch(() => undefined);
    }
    reader.releaseLock();
  }
}

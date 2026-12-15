import "server-only";
import { createHmac } from "node:crypto";
import { normalizeClientIp } from "./client-ip";

const DOMAIN = "taskflow:diagnostic-ip:v1\0";

function isHex32(value: unknown): value is string {
  return typeof value === "string" && value.length === 64 && /^[a-f0-9]{64}$/.test(value);
}

/** Format validation only; the authorized test harness must generate random challenges. */
export function isDiagnosticChallenge(value: unknown): value is string {
  return isHex32(value);
}

/**
 * Diagnostic only. Call after authorization and provider context extraction.
 * Pass only the dedicated secret from authorizeDiagnostic and the extracted IP.
 * Never accept an IP from the caller, log inputs, or persist the result.
 */
export function createDiagnosticFingerprint(
  ip: unknown, challenge: unknown, secret: unknown,
): string | null {
  if (!isDiagnosticChallenge(challenge) || !isHex32(secret) ||
      typeof ip !== "string" || ip.length === 0 || ip.length > 64 ||
      ip !== ip.trim()) return null;

  try {
    const normalized = normalizeClientIp(ip);
    if (!normalized || normalized === "0.0.0.0" || normalized === "::") return null;
    // Fixed-length challenge bytes and a delimiter make the message unambiguous.
    return createHmac("sha256", Buffer.from(secret, "hex"))
      .update(DOMAIN, "utf8")
      .update(Buffer.from(challenge, "hex"))
      .update("\0", "utf8")
      .update(normalized, "utf8")
      .digest("hex");
  } catch {
    return null;
  }
}

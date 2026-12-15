import "server-only";
import { getContext } from "@netlify/functions";
import { isIP } from "node:net";
import { normalizeClientIp } from "./client-ip";

export type DiagnosticClientIp = Readonly<{
  ip: string;
  family: 4 | 6;
}>;

/**
 * Diagnostic only: call after successful authorizeDiagnostic().
 * The provider context is a candidate trust boundary, not yet approved
 * for production rate limiting. Never expose or log the returned raw IP.
 * Do not cache context, accept request headers, or synthesize an identity.
 */
export function readDiagnosticClientIp(): DiagnosticClientIp | null {
  try {
    const context = getContext();
    const raw: unknown = context?.ip;
    if (typeof raw !== "string" || raw.length === 0 ||
        raw.length > 64 || raw !== raw.trim()) return null;

    const ip = normalizeClientIp(raw);
    if (ip === null || ip === "0.0.0.0" || ip === "::") return null;
    const family = isIP(ip);
    if (family !== 4 && family !== 6) return null;

    return { ip, family };
  } catch {
    // Missing request scope, malformed context or provider failure.
    // Never log provider errors: they could contain request information.
    return null;
  }
}

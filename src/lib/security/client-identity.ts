import "server-only";
import { createHmac } from "node:crypto";
import { normalizeClientIp } from "./client-ip";
import { isolatedLeadTestAllowed } from "./test-access";

/** Input must come from a trusted network boundary, never arbitrary headers. */
export function hashClientIp(ip: string, secret: string | undefined): string | null {
  if (!secret || !/^[0-9a-f]{64}$/.test(secret)) return null;
  const normalized = normalizeClientIp(ip);
  if (!normalized) return null;
  return createHmac("sha256", Buffer.from(secret, "hex"))
    .update("taskflow:client-ip:v1\0" + normalized, "utf8")
    .digest("hex");
}

/** Local integration only. Production identity intentionally fails closed. */
export function resolveClientHash(request: Request): string | null {
  if (!isolatedLeadTestAllowed(request)) return null;
  // Fixed synthetic loopback identity; ignore every client-supplied IP header.
  return hashClientIp("127.0.0.1", process.env.RATE_LIMIT_HMAC_SECRET);
}

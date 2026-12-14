import "server-only";
import { isIP } from "node:net";

/** Accept a single bare IP, not a header chain, port, scope or URL. */
export function normalizeClientIp(input: string): string | null {
  if (input.length > 64 || input.includes("%")) return null;
  const ip = input.trim();
  const family = isIP(ip);
  if (family === 4) return ip;
  if (family !== 6) return null;

  // WHATWG URL serializes validated IPv6 literals canonically.
  const canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
  // Collapse IPv4-mapped IPv6 to the same identity as IPv4.
  const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(canonical);
  if (mapped) {
    const high = Number.parseInt(mapped[1], 16);
    const low = Number.parseInt(mapped[2], 16);
    return [high >> 8, high & 255, low >> 8, low & 255].join(".");
  }
  return canonical;
}

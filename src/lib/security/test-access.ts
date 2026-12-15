import "server-only";
import { timingSafeEqual } from "node:crypto";

// Until the public launch review is complete, only isolated development tests may write.
export function isolatedLeadTestAllowed(request: Request): boolean {
  if (process.env.NODE_ENV !== "development" || process.env.LEAD_INTEGRATION_TEST_MODE !== "true") return false;
  if (process.env.SUPABASE_URL !== "http://127.0.0.1:15421") return false;
  if (process.env.NEXT_PUBLIC_SITE_URL !== "http://127.0.0.1:3000") return false;
  const expected = process.env.LEAD_TEST_TOKEN;
  const actual = request.headers.get("x-taskflow-test-token");
  if (!expected || !/^[a-f0-9]{64}$/.test(expected) || !actual || !/^[a-f0-9]{64}$/.test(actual)) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
}

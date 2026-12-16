import "server-only";
import { siteOrigin } from "@/lib/release/site";
import { normalizeClientIp } from "./client-ip";

export type Deployment = {
  ip?: string;
  deploy?: { context?: string };
  site?: { id?: string };
};
const admitted = new WeakMap<Request, string>();

// Only the native function wrapper can supply platform context. No request
// headers or query parameters can supply a client address or deployment ID.
export function admitDeployment(
  request: Request,
  context: Deployment,
): boolean {
  const env = process.env;
  const url = new URL(request.url);
  const ip = typeof context.ip === "string" && normalizeClientIp(context.ip);
  const rate = env.RATE_LIMIT_HMAC_SECRET ?? "";
  const replay = env.TURNSTILE_REPLAY_HMAC_SECRET ?? "";
  if (
    !ip ||
    context.deploy?.context !== "production" ||
    !env.TASKFLOW_SITE_ID ||
    context.site?.id !== env.TASKFLOW_SITE_ID ||
    env.LEAD_SUBMISSIONS_ENABLED !== "true" ||
    env.LEAD_RETENTION_READY !== "true" ||
    env.LEAD_INTEGRATION_TEST_MODE === "true" ||
    env.TURNSTILE_TEST_MODE === "true" ||
    env.LEAD_TEST_TOKEN ||
    request.headers.has("x-taskflow-test-token") ||
    request.headers.has("x-taskflow-test-challenge") ||
    url.origin !== siteOrigin ||
    env.NEXT_PUBLIC_SITE_URL !== siteOrigin ||
    !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(env.SUPABASE_URL ?? "") ||
    !env.SUPABASE_SECRET_KEY?.startsWith("sb_secret_") ||
    !env.TURNSTILE_SECRET_KEY ||
    /^[123]x0{8}/.test(env.TURNSTILE_SECRET_KEY) ||
    ![rate, replay].every((value) => /^[a-f0-9]{64}$/.test(value)) ||
    new Set([rate, replay, env.TURNSTILE_SECRET_KEY, env.SUPABASE_SECRET_KEY])
      .size !== 4
  )
    return false;
  admitted.set(request, ip);
  return true;
}

export function deploymentAddress(request: Request) {
  return admitted.get(request);
}

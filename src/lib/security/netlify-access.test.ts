import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { siteOrigin } from "@/lib/release/site";
import { admitDeployment } from "./netlify-access";
import { hashClientIp, resolveClientHash } from "./client-identity";
import { readLeadRequest } from "./lead-request";

const ctx = {
  site: { id: "site" },
  deploy: { context: "production" },
  ip: "192.0.2.7",
};
const request = (headers = {}, origin: string = siteOrigin) =>
  new Request(origin + "/api/contact", {
    method: "POST",
    body: "{}",
    headers: {
      origin,
      "content-type": "application/json",
      "x-forwarded-for": "192.0.2.9",
      ...headers,
    },
  });
const settings = {
  TASKFLOW_SITE_ID: "site",
  NEXT_PUBLIC_SITE_URL: siteOrigin,
  LEAD_SUBMISSIONS_ENABLED: "true",
  LEAD_RETENTION_READY: "true",
  TURNSTILE_SECRET_KEY: "provider-fixture",
  SUPABASE_URL: "https://fixture.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_test",
  RATE_LIMIT_HMAC_SECRET: "ab".repeat(32),
  TURNSTILE_REPLAY_HMAC_SECRET: "cd".repeat(32),
  TURNSTILE_TEST_MODE: "false",
  LEAD_INTEGRATION_TEST_MODE: "false",
  LEAD_TEST_TOKEN: "",
};
beforeEach(() => {
  for (const [key, value] of Object.entries(settings)) vi.stubEnv(key, value);
});
afterEach(() => vi.unstubAllEnvs());
it("admits only the exact platform request and ignores forwarded addresses", async () => {
  const req = request();
  expect(admitDeployment(req, ctx)).toBe(true);
  expect(resolveClientHash(req)).toBe(
    hashClientIp(ctx.ip, settings.RATE_LIMIT_HMAC_SECRET),
  );
  expect(resolveClientHash(req.clone())).toBeNull();
  expect((await readLeadRequest(req)).ok).toBe(true);
  expect((await readLeadRequest(request())).ok).toBe(false);
});
it.each([
  { ip: "" },
  { ip: "invalid" },
  { site: { id: "other" } },
  { deploy: { context: "deploy-preview" } },
  { deploy: { context: "branch-deploy" } },
])("rejects unsafe platform context %o", (overrides) => {
  expect(admitDeployment(request(), { ...ctx, ...overrides })).toBe(false);
});
it.each(["x-taskflow-test-token", "x-taskflow-test-challenge"])(
  "rejects %s",
  (header) => {
    expect(admitDeployment(request({ [header]: "test" }), ctx)).toBe(false);
  },
);
it("rejects alternate origins", () =>
  expect(admitDeployment(request({}, "https://other.invalid"), ctx)).toBe(
    false,
  ));
it.each([
  ["TASKFLOW_SITE_ID", ""],
  ["LEAD_RETENTION_READY", "false"],
  ["LEAD_SUBMISSIONS_ENABLED", "false"],
  ["LEAD_TEST_TOKEN", "unexpected"],
  ["LEAD_INTEGRATION_TEST_MODE", "true"],
  ["TURNSTILE_TEST_MODE", "true"],
  ["TURNSTILE_SECRET_KEY", "1x0000000000000000000000000000000AA"],
  ["TURNSTILE_REPLAY_HMAC_SECRET", settings.RATE_LIMIT_HMAC_SECRET],
  ["SUPABASE_URL", "http://127.0.0.1:15421"],
  ["RATE_LIMIT_HMAC_SECRET", ""],
  ["SUPABASE_SECRET_KEY", ""],
])("requires safe %s", (key, value) => {
  vi.stubEnv(key, value);
  expect(admitDeployment(request(), ctx)).toBe(false);
});

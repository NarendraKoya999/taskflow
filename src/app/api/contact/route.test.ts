import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstile: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: vi.fn() }));

import { POST } from "./route";
import { POST as postWaitlist } from "../waitlist/route";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fingerprintTurnstileToken } from "@/lib/security/turnstile-fingerprint";
import { hashClientIp } from "@/lib/security/client-identity";

const token = "synthetic-contact-token";
const replayKey = "ab".repeat(32);
const clientKey = "cd".repeat(32);
const gateKey = "ef".repeat(32);
const origin = "http://127.0.0.1:3000";
const rpc = vi.fn<(name: string, args: Record<string, unknown>) => { abortSignal: typeof dbSignal }>();
const dbSignal = vi.fn<(signal: AbortSignal) => Promise<unknown>>();
const insertSignal = vi.fn<(signal: AbortSignal) => Promise<unknown>>();
const insert = vi.fn(() => ({ abortSignal: insertSignal }));
const from = vi.fn(() => ({ insert }));
const client = { rpc, from } as unknown as ReturnType<typeof createSupabaseServerClient>;
const payload = { submissionId: "a44a01d1-2322-4308-97c3-28c2fbc670d5", name: " Test Person ", email: " Test@Example.invalid ", subject: " Test subject ", message: " Test inquiry message ", turnstileToken: token };
const verification = vi.mocked(verifyTurnstile);
const createClient = vi.mocked(createSupabaseServerClient);

function request(body: unknown = payload, headers: Record<string, string> = {}, signal?: AbortSignal) {
  return new Request(origin + "/api/contact", {
    method: "POST",
    headers: { origin, "content-type": "application/json", "x-taskflow-test-token": gateKey, ...headers },
    body: JSON.stringify(body),
    signal,
  });
}

async function expectStatus(response: Response, status: number, message?: string) {
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const body = await response.json();
  expect(body.success).toBe(status >= 200 && status < 300);
  if (message) expect(body.message).toBe(message);
}

function expectNoWrites() {
  expect(createClient).not.toHaveBeenCalled();
  expect(rpc).not.toHaveBeenCalled();
  expect(from).not.toHaveBeenCalled();
}
function expectRedemptionOnly() {
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(rpc.mock.calls[0][0]).toBe("taskflow_redeem_turnstile_token");
  expect(from).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("LEAD_INTEGRATION_TEST_MODE", "true");
  vi.stubEnv("LEAD_SUBMISSIONS_ENABLED", "true");
  vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:15421");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", origin);
  vi.stubEnv("LEAD_TEST_TOKEN", gateKey);
  vi.stubEnv("RATE_LIMIT_HMAC_SECRET", clientKey);
  vi.stubEnv("TURNSTILE_REPLAY_HMAC_SECRET", replayKey);
  vi.stubEnv("SUPABASE_SECRET_KEY", "synthetic-db-key");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "synthetic-provider-key");
  vi.stubEnv("TURNSTILE_TEST_MODE", "false");
  verification.mockResolvedValue("verified");
  createClient.mockReturnValue(client);
  rpc.mockImplementation(() => ({ abortSignal: dbSignal }));
  dbSignal.mockResolvedValueOnce({ data: "redeemed", error: null })
    .mockResolvedValueOnce({ data: true, error: null })
    .mockResolvedValueOnce({ data: true, error: null });
  from.mockImplementation(() => ({ insert }));
  insert.mockImplementation(() => ({ abortSignal: insertSignal }));
  insertSignal.mockResolvedValue({ error: null });
});
afterEach(() => vi.unstubAllEnvs());

describe("contact redemption integration", () => {
  it("redeems before both quotas and inserts only normalized lead fields with a shared signal", async () => {
    const req = request();
    await expectStatus(await POST(req), 201, "Your inquiry has been submitted.");
    expect(verification).toHaveBeenCalledExactlyOnceWith(req, token, "contact");
    expect(verification.mock.invocationCallOrder[0]).toBeLessThan(createClient.mock.invocationCallOrder[0]);
    expect(rpc.mock.calls).toEqual([
      ["taskflow_redeem_turnstile_token", { p_token_hash: fingerprintTurnstileToken(token, replayKey) }],
      ["taskflow_take_client_submission_slot", { p_endpoint: "contact", p_client_hash: hashClientIp("127.0.0.1", clientKey) }],
      ["taskflow_take_submission_slot", { p_endpoint: "contact" }],
    ]);
    expect(from).toHaveBeenCalledExactlyOnceWith("contact_inquiries");
    expect(rpc.mock.invocationCallOrder[2]).toBeLessThan(from.mock.invocationCallOrder[0]);
    expect(insert).toHaveBeenCalledExactlyOnceWith({
      submission_id: payload.submissionId, name: "Test Person", email: "test@example.invalid", subject: "Test subject", message: "Test inquiry message",
    });
    const shared = dbSignal.mock.calls[0][0];
    expect(shared).toBeInstanceOf(AbortSignal);
    expect(dbSignal.mock.calls.every(([s]) => s === shared)).toBe(true);
    expect(insertSignal).toHaveBeenCalledExactlyOnceWith(shared);
  });

  it.each(["rejected", "unavailable"] as const)("stops on Siteverify %s", async result => {
    verification.mockResolvedValue(result);
    await expectStatus(await POST(request()), result === "rejected" ? 400 : 503);
    expectNoWrites();
  });

  it.each(["", "invalid", clientKey])("fails closed for missing, malformed or reused replay key", async key => {
    vi.stubEnv("TURNSTILE_REPLAY_HMAC_SECRET", key);
    await expectStatus(await POST(request()), 503);
    expectNoWrites();
  });

  it.each(["duplicate", "capacity", "invalid", "unavailable", true, null])("stops at redemption result %j", async data => {
    dbSignal.mockReset().mockResolvedValue({ data, error: null });
    await expectStatus(await POST(request()), data === "duplicate" ? 400 : 503);
    expectRedemptionOnly();
  });

  it("fails closed on redemption transport failure", async () => {
    dbSignal.mockReset().mockRejectedValue(new Error("private diagnostic"));
    await expectStatus(await POST(request()), 503, "Submissions are temporarily unavailable.");
    expectRedemptionOnly();
  });

  it("stops when cancellation follows successful redemption", async () => {
    const controller = new AbortController();
    dbSignal.mockReset().mockImplementationOnce(async () => {
      controller.abort();
      return { data: "redeemed", error: null };
    });
    await expectStatus(await POST(request(payload, {}, controller.signal)), 503);
    expectRedemptionOnly();
  });

  it("stops before fingerprint redemption on cancellation after Siteverify", async () => {
    const controller = new AbortController();
    verification.mockImplementationOnce(async () => {
      controller.abort();
      return "verified";
    });
    await expectStatus(await POST(request(payload, {}, controller.signal)), 503);
    expectNoWrites();
  });

  it("stops on client quota without global quota or insert", async () => {
    dbSignal.mockReset().mockResolvedValueOnce({ data: "redeemed", error: null })
      .mockResolvedValueOnce({ data: false, error: null });
    const response = await POST(request());
    expect(response.headers.get("retry-after")).toBe("60");
    await expectStatus(response, 429);
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(from).not.toHaveBeenCalled();
  });

  it("stops on global quota without insert", async () => {
    dbSignal.mockReset().mockResolvedValueOnce({ data: "redeemed", error: null })
      .mockResolvedValueOnce({ data: true, error: null })
      .mockResolvedValueOnce({ data: false, error: null });
    await expectStatus(await POST(request()), 429);
    expect(rpc).toHaveBeenCalledTimes(3);
    expect(from).not.toHaveBeenCalled();
  });

  it("acknowledges a retry of an already stored submission", async () => {
    insertSignal.mockResolvedValue({ error: { code: "23505", message: 'duplicate key value violates unique constraint "contact_inquiries_submission_id_key"' } });
    await expectStatus(await POST(request()), 201);
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("fails closed on a contact insert uniqueness error", async () => {
    insertSignal.mockResolvedValue({ error: { code: "23505" } });
    await expectStatus(await POST(request()), 503);
    expect(rpc).toHaveBeenCalledTimes(3);
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("does not refund or retry redemption on lead insert failure", async () => {
    insertSignal.mockResolvedValue({ error: { code: "XX000" } });
    await expectStatus(await POST(request()), 503);
    expect(rpc).toHaveBeenCalledTimes(3);
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("keeps the isolated gate mandatory", async () => {
    await expectStatus(await POST(request(payload, { "x-taskflow-test-token": "bad" })), 503);
    expect(verification).not.toHaveBeenCalled();
    expectNoWrites();
  });

  it.each([{ submissionId: "invalid" }, { submissionId: undefined }, { name: "x" }, { email: "invalid" }, { subject: "x" }, { message: "short" }, { website: "bot" }, { turnstileToken: "" }, { status: "resolved" }])("rejects malformed contact data before verification", async patch => {
    await expectStatus(await POST(request({ ...payload, ...patch })), 400);
    expect(verification).not.toHaveBeenCalled();
    expectNoWrites();
  });

  it("does not bypass redemption for an isolated dummy token", async () => {
    vi.stubEnv("TURNSTILE_TEST_MODE", "true");
    dbSignal.mockReset().mockResolvedValue({ data: "duplicate", error: null });
    await expectStatus(await POST(request({ ...payload, turnstileToken: "XXXX.DUMMY.TOKEN.XXXX" })), 400);
    expectRedemptionOnly();
  });
  it.each(["waitlist", "contact"] as const)("rejects cross-endpoint replay after %s redemption", async first => {
    // Mock only the database's atomic ledger behavior and provider result.
    // Both routes must send the same fingerprint despite their different actions.
    const redeemed = new Set<unknown>();
    rpc.mockImplementation((name, args) => ({
      abortSignal: vi.fn(async () => {
        if (name === "taskflow_redeem_turnstile_token") {
          if (redeemed.has(args.p_token_hash)) return { data: "duplicate", error: null };
          redeemed.add(args.p_token_hash);
          return { data: "redeemed", error: null };
        }
        return { data: true, error: null };
      }),
    }));
    const contactRequest = request();
    const waitlistRequest = new Request(origin + "/api/waitlist", {
      method: "POST",
      headers: { origin, "content-type": "application/json", "x-taskflow-test-token": gateKey },
      body: JSON.stringify({ email: payload.email, consent: true, turnstileToken: token }),
    });
    const firstResponse = first === "waitlist" ? await postWaitlist(waitlistRequest) : await POST(contactRequest);
    await expectStatus(firstResponse, first === "waitlist" ? 200 : 201);
    const secondResponse = first === "waitlist" ? await POST(contactRequest) : await postWaitlist(waitlistRequest);
    await expectStatus(secondResponse, 400, "Please complete a fresh security check.");
    expect(verification).toHaveBeenCalledTimes(2);
    expect(verification.mock.calls.map(call => call[2])).toEqual(
      first === "waitlist" ? ["waitlist", "contact"] : ["contact", "waitlist"],
    );
    const redemptionCalls = rpc.mock.calls.filter(([name]) => name === "taskflow_redeem_turnstile_token");
    expect(redemptionCalls).toEqual(Array.from({ length: 2 }, () => [
      "taskflow_redeem_turnstile_token", { p_token_hash: fingerprintTurnstileToken(token, replayKey) },
    ]));
    expect(rpc).toHaveBeenCalledTimes(4);
    expect(redeemed.size).toBe(1);
    expect(from).toHaveBeenCalledExactlyOnceWith(first === "waitlist" ? "waitlist_subscribers" : "contact_inquiries");
    expect(insert).toHaveBeenCalledTimes(1);
  });

});

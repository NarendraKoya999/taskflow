# TaskFlow — API Contract
Version 1.0 | Proposed

JSON over HTTPS. Public POST endpoints only. No public listing of subscribers or inquiries.

## POST /api/waitlist
Request:
```json
{"email":"user@example.com","consent":true}
```
Email required, normalized, valid format, max 254 chars; consent must be true. Server assigns consent timestamp. New and duplicate submissions return HTTP 200 with the same response:
```json
{"success":true,"message":"Your request has been received."}
```

## POST /api/contact
Request:
```json
{"name":"Demo User","email":"user@example.com","subject":"Product inquiry","message":"I would like to know more about TaskFlow."}
```
Validate name 2–100, email format/max 254, subject 3–150, message 10–2000 chars after trim. Provide clear privacy notice before submission.
HTTP 201:
```json
{"success":true,"message":"Your inquiry has been submitted."}
```

## Errors
400 invalid input; 413 body too large; 429 rate limited; 500 unexpected failure; 503 temporary dependency outage. JSON shape: {"success":false,"message":"Human-readable generic error."}. No database errors, keys or submitted personal information in responses. Return Retry-After on throttling when possible. Reject unsupported media types (415). Implement persistent rate limits and honeypot before enabling public writes. Exact request body limit and rate thresholds to be finalized and tested.

## M9 implementation notes
Both handlers return 503 unless LEAD_SUBMISSIONS_ENABLED is exactly true. When enabled, Origin must match NEXT_PUBLIC_SITE_URL (403 otherwise). Accept application/json only; cap the streamed UTF-8 body at 16 KiB. Optional website honeypot must be empty; unknown fields are rejected. Global fixed-window quotas: waitlist 10/minute, contact 5/minute; 429 includes Retry-After: 60. Rate limiter errors fail closed. Duplicate waitlist inserts (23505) return the same generic 200 as new inserts. Unexpected or dependency failures currently return generic 503. All handler responses use Cache-Control: no-store.

These quotas are shared by all visitors and are not sufficient for public-launch abuse protection on their own. Origin checking is not authentication and can be spoofed by non-browser clients. Add edge/per-client abuse controls, request deadlines, a finalized privacy notice and retention/deletion process, and verify actual Data API behavior in an isolated test environment before enabling submissions. The frontend remains disabled in this stage. No production writes from preview or CI.

## M9.2 frontend validation
React Hook Form and Zod resolver share the API field schemas, with a boolean consent input refined to true before submission. Public forms remain disabled regardless of the API flag. For local UI testing only, set NEXT_PUBLIC_LEAD_FORM_TEST_MODE=true and restart next dev; test mode never fetches an endpoint and is excluded from production mode. The API client supports a future live mode with a 10-second client timeout, no automatic retries and generic status feedback; live mode is not selected by the page. A client timeout cannot guarantee a server write was cancelled. Keep LEAD_SUBMISSIONS_ENABLED=false. Do not use real personal information. Privacy, per-client abuse protection and isolated HTTP database tests remain launch blockers.

## M9.3 connectivity and deadlines
Request-body reads have a two-second cancellation timer (408 on timeout). The rate limiter and insert share a six-second outbound abort signal, also linked to request cancellation. Aborting HTTP cannot guarantee a database transaction did not commit. Run `node --env-file=.env.local scripts/check-supabase.mjs` locally to verify the privileged Data API RPC with an invalid endpoint, which returns false before modifying counters. No lead writes are attempted. Keep LEAD_SUBMISSIONS_ENABLED=false. This probe is not a public route. Per-client edge abuse controls and isolated write tests remain required before launch.

## M9.4 isolated integration gate
The previous enabled flag alone no longer permits writes: development mode, exact loopback Supabase and site URLs, explicit test mode and a 256-bit hex test token header are all required. Production and hosted writes are blocked by application code. The integration script exercises real HTTP responses and synthetic inserts against the disposable local stack. This token gate is not public per-client throttling; that remains a deployment prerequisite. See supabase/README.md.

## M9.5.3 client identity
The server-only identity utility validates bare IPv4/IPv6 addresses, canonicalizes IPv6, collapses IPv4-mapped IPv6 and rejects scopes, ports and header chains. HMAC-SHA256 uses a separate random 32-byte key encoded as 64 lowercase hex characters, with a versioned domain prefix. Only the hex digest is intended for the counter table. These identifiers are pseudonymous; shared IPs share quotas and IPv6 address rotation can evade per-address limits. Key rotation resets identity continuity until old counters expire. Do not log raw IPs or keys in application code; infrastructure logging is separate. No production IP source is trusted yet. The resolver returns null outside the exact existing isolated development gate and uses a fixed synthetic loopback identity inside it, ignoring all forwarded headers. This is not a production proxy adapter. Routes remain unchanged; per-client RPC integration, provider-specific trust validation, Turnstile and privacy review are pending. Generate keys separately per environment, never reuse the test token or Supabase key. Run npm run test:unit for identity tests.

## M9.5.4 per-client admission
Both POST routes now resolve a client hash after validation and before constructing the database client. Missing identity returns generic 503. The client RPC runs before the global RPC; either false result returns generic 429 with Retry-After: 60, while errors or non-boolean results fail closed with 503. The two RPCs and insert share the existing six-second abort deadline, with cancellation checked between operations. Admissions are separate transactions: a global rejection or insert failure can still consume a client slot; duplicates consume quota. No automatic refunds or retries. The local HTTP suite requires the existing loopback/token gate plus the HMAC key, starts valid submissions near a fresh minute, and checks three waitlist admissions (including a duplicate), two contact admissions and spoofed-header rejection at each ceiling. Run without concurrent local submission traffic. Inspect local database counts to verify rejected requests did not consume global slots or insert leads. Production remains disabled; a trusted production identity adapter and Turnstile are required before launch.

## M9.5.5.3–4 Turnstile verifier (not yet wired to routes)
The server-only utility posts the token and server secret to the fixed HTTPS Cloudflare Siteverify endpoint, without remoteip, logs, redirects or automatic retries. It rejects malformed tokens (maximum 2048 characters), validates the response shape, checks the configured site hostname and endpoint action in real mode, and fails closed on transport, configuration or unexpected response errors. The request cancellation signal and a three-second deadline cover fetch and response parsing. Results are verified, rejected or unavailable; the future route integration will map rejection to a generic 400 and unavailable to 503 before any quota or insert operation. Official dummy keys are allowed only with TURNSTILE_TEST_MODE=true, LEAD_SUBMISSIONS_ENABLED=true and the existing authenticated isolated loopback gate. Cloudflare dummy responses return example.com and omit action, so this specific exception is test-only; never use dummy credentials on a deployment. Unit tests mock Siteverify, including binding mismatches and timeout-or-duplicate. Real verification and replay behavior still require testing; Cloudflare documents a possible convergence window for simultaneous token redemption, so strict concurrent replay prevention requires a separate application-side design. See https://developers.cloudflare.com/turnstile/get-started/server-side-validation/ and https://developers.cloudflare.com/turnstile/troubleshooting/testing/. Existing API and frontend behavior are unchanged until integration. Public submissions remain disabled.

## M9.5.5.5 frontend widget (not mounted by forms yet)
The reusable client component at src/components/ui/turnstile-widget.tsx accepts siteKey, action, onTokenChange and optional resetVersion. Mount only in an explicitly permitted form mode; never mount it on disabled forms or silently bypass a missing token. Shared explicit Cloudflare script loading has a 15-second deadline; each widget has independent callbacks, manual retry, token invalidation and removal on cleanup. The component clears tokens on expiration, error, reset and unmount; its conservative 290-second local timer is not a substitute for Siteverify. Parent forms must synchronously consume/clear the token before submission, increment resetVersion after every attempted submission, disable overlapping attempts, and never persist tokens or put them in URLs. Dummy site keys are restricted to loopback development; no production widget is configured yet. No API routes or existing forms changed in this step. The jsdom lifecycle tests mock Cloudflare, not real browser challenges. See https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/ and the widget configurations guide. Before mounting, review privacy disclosures and CSP allowances for challenges.cloudflare.com. Public submissions remain disabled.

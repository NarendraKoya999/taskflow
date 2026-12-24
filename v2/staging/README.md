# TaskFlow V2 hosted-compatible pathway — checkpoint 2
**Scope:** approved isolated local development only. No hosted provisioning, billing, secrets, email, remote push, deploy or real user data.

## What this checkpoint does
- Separate staging entry and static build from the existing local V2 loopback server and V1 Next.js packaging. Shared owner-scoped workspace core preserves the local wrapper's exact loopback/key validation; regression tests cover existing local behavior.
- Static fixture manifest is pinned to reserved HTTPS .invalid site/API origins and a synthetic publishable key. No actual hosted project can be selected by environmental variables or config substitution. Runtime rejects wrong site, tampered configuration and cross-origin API requests; redirects are not followed and ambient cookies are omitted.
- Real Supabase SDK is exercised with mocked transport; existing per-owner JWT and row-owner checks remain. Synthetic email addresses only; simulated invitation/recovery now available, but no real sending, signup or self-service deletion. No real Auth, DB, SMTP or staging deployment is verified.
- Isolated static files with no-store/noindex, restrictive CSP, referrer and frame protections, plus SHA-256 manifest marked deployable=false. No functions, redirect fallback, V1 asset, production configuration or secret in the artifact. Netlify _headers is a proposed static artifact format, not evidence of hosted behavior.
- Offline candidate format check refuses existing V1 Supabase refs/site names, HTTP, URL tricks, and nonpublishable key shapes. It does not verify project ownership or approve any candidate. It is not imported into the browser build.

## Run locally
From the sandbox root:
```powershell
node --test v2/tests/staging.node.mjs v2/tests/staging-email.node.mjs
node v2/staging/build.mjs
$env:CHROMIUM_PATH = node -p "require('@playwright/test').chromium.executablePath()"
node --test v2/tests/staging.browser.mjs v2/tests/staging-email.browser.mjs
```
The first test uses intercepted SDK requests. The build writes a unique ignored build/ directory and is deliberately not deployable. The browser test intercepts both reserved origins in Chromium (no DNS or live requests); it tests wrong-origin and tampered-config rejection, synthetic sign-in, owner-scoped task creation/read and logout. No Docker/Supabase local stack required. Do not upload or deploy the build directory. Node regression suite: `node --test v2/tests/*.node.mjs`.

## Remaining approval gates
1. Synthetic invitation/recovery implemented; see [email lifecycle](EMAIL-LIFECYCLE.md). Verify both browser fixture tests, then separately test the token-hash flow against actual local GoTrue before any hosted configuration. Real SMTP delivery, exact token purpose/replay/expiry and production policies remain unverified.
2. Design and implement server-side hosted deletion with independently durable intent/receipt ledger, scoped secrets, reauthentication, CSRF and rate limits, verified restore reconciliation, fail-closed outcomes. Current local synthetic deletion test remains separate.
3. Privacy, retention, hosted Auth restore, backup policy, session policy, manual usability and operations/rollback review. No real user content collected.
4. Owner approves budget/capacity, new isolated project sites and provisioning. Confirm actual project ownership, project/URL/key parity, exact HTTPS redirects, private access model and platform entitlements. Do not reuse existing TaskFlow sites or databases. A later specific reviewed change must replace fixture-only pins with approved targets; no environment override alone can activate this build.
5. Separate deployment and pilot approval after hosted QA, source hashes, secret handling, rollback and privacy review. Owner-only fictional staging first.

Reference: https://docs.netlify.com/manage/routing/headers/ (static header artifact syntax; hosted application requires actual deployment verification).

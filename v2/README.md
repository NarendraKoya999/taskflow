# TaskFlow V2: isolated engineering checkpoint (2026-12-23)

> Historical development checkpoints below record the state at their original dates. For the current import and outstanding hosted gates, see [V2 migration plan](../docs/V2-MIGRATION.md). The public demo and private workspace are distinct execution modes.

Upstream baseline `c8181d7d4f6097fee1d76500397c53d59fb43da3`; verified Git tree `ed0163155f05319b326464fab5c32ccde501af12`.
All 158 blobs matched upstream SHA. The local branch is based on a reconstructed identical tree, not original commit history. No push, deployment, or hosted writes.

## Implemented
- Two-table PostgreSQL migration in **v2/supabase/migrations**, separate from V1 lead intake. Column grants, owner-only RLS, composite owner/project FK, server timestamps, and restricted deletion. V1 demo uses `in-progress` and Title Case priority; V2 uses `in_progress` and lowercase. Map explicitly when implementing UI.
- Local-only auth client factory and credential sign-in, verified identity and local sign-out adapter. Browser session storage optional, default in-memory. No signup or admin API; invite/recovery callback and UI are NOT implemented or exercised yet.
- Node auth mock tests and real embedded PostgreSQL tests via pinned PGlite, using fabricated roles and identity claims only.

## Run without contacting a hosted project
From repository root, after installing pinned dependencies:

    npm ci
    node --test v2/tests/*.node.mjs
    npm run test:unit
    npm run test:database

The V2 tests use Node's runner and filenames intentionally avoid Vitest auto-discovery. No CI workflow changes. No real authentication server, JWT verification or REST API is tested by PGlite.

## Next local integration gate (not run)
Docker and Supabase CLI are unavailable in this workspace. On a disposable development machine use the official Supabase CLI and Docker. Inspect and validate v2/supabase/config.toml against the installed CLI version before starting anything. Use `cd v2` and verify working directory; run config validation before local start, then inspect local status. Confirm all ports/project identifiers and ensure only disposable local endpoints. Do not run link, db push, remote reset, or commands in root supabase directory. Local UI origin proposed as 127.0.0.1:3001; callback and invite acceptance must be implemented. Use only synthetic users and local public key, never production credentials. The config has no hosted identifiers or secrets. Invite-only behavior must be verified in real Auth before pilot. End-to-end two-user API and sign-in/recovery, local sign-out data clearing, expired sessions, account erasure, and restore remain required.

## Infrastructure verification
GitHub main unchanged at baseline on initial read. Repository describes manual Netlify packaging with environment allowlist and lead write gate. The V2 directory is outside V1 release package copy list. Hosted configuration, deploy ID, migration state, quota, actual form write mode and backup capabilities are not verified. Supabase and Netlify account connectors are not installed. Do not assert current form writes are enabled or disabled. Get read-only metadata before any future hosted action.

## Sources
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/getting-started/api-keys
- https://supabase.com/docs/guides/local-development/cli/config
- https://supabase.com/docs/guides/auth/redirect-urls

## Observed local results
- V2: 9/9 top-level Node tests passed (5 auth adapter/mock tests, 4 PGlite database scenarios; each database scenario checks multiple assertions).
- V1: 276/276 Vitest tests passed; existing embedded database test passed (grants, replay, quotas, retention, erasure, restore), ESLint passed, Next type generation + TypeScript passed.
- Initial V2 database test expected 23503 for RESTRICT deletion; PGlite returned 23001 (correct rejection). Test now accepts both documented integrity error outcomes only for the named foreign key. Initial V1 Vitest discovery attempted to run node:test files; changed filenames to .node.mjs; rerun passed.
- No full Next.js build, full local Supabase/Auth HTTP stack, hosted verification, real-device testing or security vulnerability scan claimed.

## Follow-up checkpoint: project/task data adapter (2026-12-23)

`workspace/data.mjs` now implements local-only project and task CRUD through the installed Supabase SDK. The caller must provide the expected verified owner UUID. Every request verifies the session token via Auth, pins that token for the REST client, and checks the response owner and current session before exposing data. The SQL RLS policies remain the authorization boundary. Strict Zod inputs exclude owner/system fields, write responses must confirm exactly one row, and lists use explicit 100-row pages. Generate a create UUID once and reuse it for reconciliation; do not blindly retry a write whose outcome is uncertain. UI wiring, session cache clearing, pagination UX, task date sorting and real multi-device persistence are not implemented. The SDK tests use synthetic Auth and injected fetch responses, not a real Auth server or PostgREST. Do not treat them as integration/security certification.

Read-only provider checks completed in separate prior turns: both Supabase environments healthy, V1 lead tables only; two free active project slots occupied. Netlify production/staging ready; production has no Netlify functions, staging has two; native Forms off. External relay switches, exact published artifact hash and hosted recovery remain unverified. No production/staging modifications or deployment. Docker/CLI still unavailable; full local integration remains a blocking gate.

## Follow-up checkpoint: private workspace interface (2026-12-23)

Standalone React interface under `v2/ui` uses the existing local-only Auth and workspace data adapters. It deliberately does not add a route to the V1 Next app or change packaging. Run `node v2/ui/serve.mjs` from the repository root after starting the disposable Supabase stack; supply only its publishable/anon key via `TASKFLOW_V2_LOCAL_PUBLIC_KEY` in your local environment. The server binds 127.0.0.1:3001, rejects unexpected Host values, serves only four allowlisted assets, and uses a CSP with only the local Supabase API as an external connection destination. It does not persist login on reload. Without the local public key, the real entry shows an unavailable state. Do not expose the local server or reuse hosted keys. No registration, recovery, or email invitation code is implemented.

The interface includes sign in/out, client project list/create/rename/delete, task create/edit/delete/status/priority/due date, project and Today/Overdue filters, confirmed write refresh, empty/loading/error states and account-switch clearing. Errors block further mutations until refresh. Date filters use local calendar date, not UTC. Records are loaded in pages of 100, with a 10,000-record safety ceiling. No automatic retries. The test fixture is a separate entry and is not bundled into the normal local server. Tests use fictional accounts and records only. Run `node --test v2/tests/*.node.mjs` for the embedded SQL, mock SDK, simulated DOM and HTTP server checks. Optional full browser test: `CHROMIUM_PATH=/path/to/chromium node --test v2/tests/ui.browser.mjs` (not part of default Node test glob). The default Chromium wrapper is present but executable missing in this environment; actual layout, keyboard, accessibility, and browser interactions are not verified. Docker and Supabase CLI remain missing; no real Auth/PostgREST, reload/device persistence, hosted configuration, or deploy tested.

## Follow-up checkpoint: real integration acceptance runner (2026-12-23)

The real Auth/PostgREST acceptance gate is executable but **not run against a real local stack here**. Docker, Supabase CLI and Chromium binary are missing. No hosted project is a test fallback. `v2/integration/run.mjs` requires the exact disposable project, loopback port, local public and admin keys, explicit opt-in and matching active Docker services. It rejects remote Docker contexts, non-local HTTP origins, redirects and missing/mismatched keys. Admin key is process-only, used solely to create and delete fictional test identities; browser UI never receives it. If the gate fails, synthetic records can remain in the disposable database; no automatic resets or mass deletions. The test checks anon CRUD denial, disabled public signup, two confirmed synthetic users, invalid credentials, real adapter project/task CRUD, direct API cross-owner attacks, owner spoofing, FK isolation, duplicate ID, refresh/logout/relogin, retained tasks and exact cleanup. Logout is not instantaneous JWT revocation; actual expiry, invitation/recovery and hosted backup remain separate gates.

Windows handoff (fresh local disposable development stack only):
1. Install/start Docker Desktop and install the official Supabase CLI using the linked official local development guide. Confirm this computer can run the local stack. Keep its exposed ports private; do not allow incoming public traffic. Use Node 24 and `npm ci` in the reconstructed repo checkout after applying the cumulative patch to the verified baseline. Never use production secrets.
2. In PowerShell from the repository root: `cd v2`; check `supabase --version`, `supabase start --help` and `supabase status --help` before running `supabase start`. Verify the project config, expected project ID and local ports. If the CLI config or container naming differs, stop for review rather than bypassing the preflight. Do not run link, db push, remote reset, or root V1 migrations. Do not retry against any hosted endpoint.
3. Return to repo root (`cd ..`). Run `./v2/integration/run-local.ps1`. It obtains only local status output in memory, checks the exact URL, sets child-process env, runs the opt-in test and restores the environment; do not share the status output or keys. On execution-policy restriction, run from an authorized PowerShell session rather than changing system security settings. If a step fails, report only PASS/failure lines without tokens, then stop.
4. On success, separately test actual browser workspace and Auth invitation, recovery, expiry and data export/deletion. A passing integration gate is not approval to deploy or claim market fit. If the local stack cannot run on Windows, select another isolated development environment; hosted resources require separate owner approval.

Official guides: https://supabase.com/docs/guides/local-development ; https://supabase.com/docs/reference/cli/supabase-status ; https://supabase.com/docs/reference/javascript/auth-admin-createuser ; https://supabase.com/docs/reference/javascript/auth-refreshsession ; https://supabase.com/docs/reference/javascript/auth-signout

## CLI v3.8.0 compatibility follow-up
Windows startup reported that `[inbucket]` was removed in CLI v3. Rename to `[local_smtp]`, preserving enabled and port (16424). Official v3 migration guide confirms the change. TOML parsed with all other settings unchanged; CLI validation and stack startup must be run on the Windows development machine. Do not change hosted config. URL: https://supabase.com/docs/guides/local-development/cli/config

### Windows local integration gate — 2026-12-23

Owner-provided terminal output confirms Supabase CLI 3.8.0 config validation and all eight real local integration groups passed on Docker 29.10.2. Keep `[auth] enable_signup = false` and `[auth.email] enabled = true` to permit invited/confirmed users to authenticate without permitting public registration. `[local_smtp]` replaces `[inbucket]`. The initial gate failed at authentication before this correction; the corrected configuration passed. This evidence is owner-reported, not independently rerun in this workspace. Browser UI, real invitation/recovery, expiry, privacy/export and hosted release gates remain pending. Do not expose the Docker daemon to resolve the optional analytics warning.

### Real local browser checkpoint — 2026-12-23

Owner-provided Windows terminal output confirms the Chromium fixture test passed after explicit task-select labels (1/1) and `run-local.ps1 -Browser` passed all five real browser groups: confirmed-user UI sign-in, CRUD with independent DB readback, account isolation and persistence across sign-out/reload with reauthentication, no horizontal overflow at the tested mobile viewport, and exact synthetic cleanup/local network boundary. Evidence refers to isolated checkpoint 53a8e1d; it was not independently executed against Docker in this workspace. V1 and hosted projects remain unchanged.

Next gate: invite-only onboarding and recovery. First verify disposable local SMTP capture (127.0.0.1:16424), not external email, and preserve global public signup denial. Then implement trusted operator invite and generic recovery request, a strictly local callback and single-use token verification, password setting only for verified recovery/invitation context, session clearing, expiry/replay/invalid token checks, non-disclosure of credentials, and exact fictional account cleanup. Do not expose admin keys or publish recovery links in logs. Actual email delivery, callback behavior, expiry, accessibility, account export/deletion and hosted release remain unverified.

### Local browser invitation and recovery gate

After the real local Auth email gate passes, run `v2/integration/run-local.ps1 -EmailBrowser` with Chromium installed and port 3001 free. The test creates only one fresh fictional account, uses the verified local Mailpit search API, opens the actual Auth verification redirect in Chromium, sets and rotates the password, checks malformed/replayed links and removes the exact synthetic identity. No admin key is passed to the browser. The UI uses a separate non-persistent implicit callback session, removes fragments immediately, and requires a fresh sign-in after saving. Recovery requests are limited to fictional `example.invalid` addresses. Local callback rejection of stale JWTs does **not** establish timed server-side email-link expiry. Private hosted routing, production recovery design, privacy and release still require separate review.

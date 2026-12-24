# TaskFlow V2 — Local release readiness review
**Review date:** 23 December 2026 | **Owner:** Narendra Koya | **Scope:** isolated local V2; no remote writes.

## Decision
**GO for local engineering and staging design. NO-GO for hosted deployment or real-user onboarding today.** The local workspace is a validated proof of engineering, not a production-ready SaaS or demonstrated market fit. Existing TaskFlow V1 and its public portfolio demonstration must remain unchanged.

## Evidence and scope
- Source checkpoint 00de9f5 plus this review: 52 tracked V2 files at the checkpoint; git diff main..00de9f5 contains only v2/ paths (1,889 insertions). No push or hosted change. Windows owner-generated migration 20261223152534 applied only to the local database; its SQL template is tracked here, not the generated timestamped file. Do not treat the sandbox as a synced remote branch.
- Owner terminal, Windows local stack: API/RLS 8/8; fixture browser 1/1; real CRUD browser 5/5; email 5/5; Auth browser 4/4; expiry 7/7; session browser 4/4; export 3/3; deletion 5/5; PostgreSQL recovery 5/5; accessibility 17/17 reported checks including 11 axe scans, no detected violations and one manual-review rule per scan. These are owner-provided terminal observations, not an independent hosted certification.
- Re-run in the review workspace: 47/47 Node tests; dependency install inventory npm ls exit 0; ESLint 41 files, 0 errors, 1 warning (Next-specific location.assign relative path rule, for standalone React V2; retain current route semantics pending hosted routing design). npm audit full and omit-dev each returned zero known vulnerabilities at review time; advisory visibility, supply-chain integrity, future findings and actual deployed bundle remain separate. No dependency upgrade performed.
- Local release-review.mjs: real entry and synthetic fixture bundles built separately; no-store, referrer, MIME and CSP headers checked; fixture sign-in literals absent in real bundle; placeholder publishable key present only in config response; no long sb_secret_ literal detected in the bundle; deletion endpoint disabled by default; callback/recovery routes present. JS/CSS hashes are local build evidence, not deployed artifact parity. These checks are narrow, not a full secret scanner or security audit.
- Recovery drill: 15,535-byte synthetic archive; 0.58 seconds backup; 4.90 seconds recovery through deletion reconciliation and security checks. No production RPO/RTO claim; Auth users are fixtures in that recovery drill, and the receipt is an in-memory test model.
- Accessibility: automated scans passed at 320/375/768/1280 CSS pixels. Screen-reader/physical device/zoom/manual-review rules, real-user task completion and market demand remain unverified.

## Read-only provider inventory (23 December)
Supabase lists two healthy existing projects: taskflow and taskflow-staging, both ap-south-1, PostgreSQL 17, same Narendra Dev Studio organization. Netlify lists taskflow-by-narendra and taskflow-staging-by-narendra; both current deployments ready. Reported password/SSO access controls false on both; this does not establish all access restrictions. Neither is a dedicated new V2 environment. Plan code nf_team_dev is returned for both Netlify sites; do not infer current credit entitlements or billing from that code. Supabase organization plan not verified. No secrets or user records requested.

## Release-blocking decisions (prioritize before hosted pilot)
| Priority | Requirement | Why / acceptance evidence |
| --- | --- | --- |
| P0 | Independent V2 site/database | Dedicated new staging environment, exact allowlisted project/API origin, no reuse of existing V1 or lead staging resources, separate scoped credentials and environment config. Verify reject all unexpected hosts. |
| P0 | Environment-specific app build | Current local client, server, CSP, and callback are hard-coded to loopback; keep them isolated. Create explicit hosted staging entry/config, never parameterize away the local safety guard. Build an artifact outside V1; verify direct URL routing, HTTPS, CSP, no-index, visitor access and no secrets in bundles. |
| P0 | Real Auth email and recovery | Local Mailpit and example.invalid-only recovery are deliberate test restrictions. Configure trusted SMTP sender, exact HTTPS callback allowlist, server-validated single-use tokens, redirect and replay/expiry tests, rate limits, invite-only signup disabled. Define session policy; no real email before approval. |
| P0 | Account deletion end-to-end | Current delete endpoint is enabled only in guarded synthetic tests; no hosted endpoint exists. Design server-side same-identity reauth, explicit confirmation, CSRF/origin validation, rate limiting, scoped secrets and fail-closed errors. Implement durable independent deletion-intent/receipt ledger and reconciliation; do not promise cross-service atomicity. |
| P0 | Backup, retention and restore | Choose plan; agree actual retention policy and backup encryption/access; test off-host recovery including Auth, roles and sessions, replay durable deletion records before access, and measure recovery with representative load. Stop restore cutover if ledger completeness cannot be verified. |
| P0 | Privacy notice and user consent | Before collecting real data: confirm purpose, data categories, providers, retention, backup/deletion behavior, account support and contact route; truthful user-facing notice and owner review. No legal compliance claim; obtain appropriate review before real use. |
| P0 | Staging acceptance / rollback | Owner-only site access first, exact source/hash/migrations/env checked, full local/hosted security regression with fictional accounts, no V1 modification, cost and manual approval record. No actual deployment today. |
| P1 | Manual accessibility and usability | Review each axe incomplete rule, NVDA + Chromium, zoom, touch, phones/tablets, keyboard-only flows, 5 fictional tasks across 3 projects; capture timings/errors and participant feedback. No conformance or market-fit claim. |
| P1 | Observability and operation | No credentials or private tasks in logs, least-privilege error monitoring, resource/cost alerting, documented incident response, reset/rollback owner. |
| P1 | Market evidence | 5–8 opt-in freelancer interviews and subsequent controlled pilot; validate actual workarounds, task completion, repeated usage and willingness to switch. No outreach or pilot without approval. |

## Proposed staging design and cost scenarios
Owner-only private V2 staging first: separate Netlify project with its own build artifact and separate Supabase PostgreSQL/Auth project, invite-only, fictional tasks only. Do not reuse taskflow-staging (existing V1 lead workflow). Preserve local-only gates and avoid public signup; launch is a separate decision.

Public vendor pricing checked 23 Dec 2026, USD, before taxes/usage/SMTP/add-ons:
- Supabase Free $0, two active projects limit and no automated daily database backups. Two existing active projects observed; eligibility for a third independent project is unverified. Do not upgrade or change the existing organization without owner's approval.
- Supabase Pro starts $25/month for a new eligible organization's first project, additional projects from $10/month; daily backups with 7-day retention. Separate V2-only organization/plan, subject to eligibility and explicit approval; a third in the existing organization could change that organization's bill and V1 dependency, so do not assume a $25 total/increment.
- Netlify published credit-based plans: Free $0, Personal $9/mo, Pro $20/mo. Owner-only private deploys on credit-based Free/Personal; private team access on Pro. Existing account's plan/entitlement not confirmed. New private owner-only staging may be $0 if eligible; external pilot access requires separately verified access model and approval. Don't rely on site secrecy for DB access.
- Indicative new isolated V2 project baseline $0/month only if free capacity exists and manual backup policy is accepted; paid baseline from $25/month with eligible free Netlify plus Supabase Pro, before additional costs. Neither plan has been selected or purchased. Verify actual dashboard quota, pricing/credits, taxes, spend cap and SMTP costs before provisioning.

Vendor references:
- https://supabase.com/pricing
- https://supabase.com/docs/guides/platform/backups
- https://www.netlify.com/pricing/
- https://docs.netlify.com/deploy/protect-deploys/

## Rollback and release order (design only)
1. Owner approves hosted-ready development scope, separate site/DB design and cost ceiling. Build environment-specific code locally and re-review. Approval to design is not approval to create or deploy.
2. Obtain separate explicit provisioning approval. Create only the new isolated V2 resources. Record pre-change inventories, keys only through scoped environment configuration; do not publish them. Verify access with fictional accounts, manual QA and restore drill.
3. Obtain separate deployment/pilot approval after accepted staging evidence. Record artifact hash, migration state, config, rollback target and acceptance. Keep V1 unchanged.
4. On suspected leakage, stop V2 access/traffic, revoke sessions as appropriate, preserve sanitized evidence and notify owner; roll back the V2 UI only to a compatible known-good version. Database changes are forward-fix or separately authorized isolated restore; never restore old data over live V1/V2 without a reconciliation/approval process.
5. Discuss public release and pricing only after observed real-user evidence and separately approved privacy/security gates.

## Repeatable local artifact check
From sandbox root: `node v2/integration/release-review.mjs`.
For local regression: `node --test v2/tests/*.node.mjs`; on Windows run the prior `-Browser` and `-Accessibility` gates using existing disposable stack if requested after changes. Do not run hosted packaging or deployment commands. Audit reports are time-specific.

## Portfolio claim
Safe wording: “Built and validated a private TaskFlow V2 workspace locally using PostgreSQL, per-user authorization, invitation/recovery, privacy export and deletion, isolated PostgreSQL recovery, and automated accessibility testing with fictional data.” Do not claim production readiness, user adoption, market fit, WCAG compliance or hosted recovery until supported.

# Temporary Netlify client-context diagnostic

Scope: spike/netlify-client-context only. This is not production authorization.
No deployment, real provider credentials, or database writes are required for environment preparation.

## Configuration contract

All four TASKFLOW_DIAGNOSTIC_* variables are server-only. The endpoint must reject
requests unless TASKFLOW_DIAGNOSTIC_ENABLED is exactly true, the origin is a
canonical HTTPS origin for the approved temporary site, and both secrets are
distinct 64-character lowercase hexadecimal strings. Reject secret reuse with
existing lead, rate-limit, replay, or provider credentials. No default keys,
header-derived origins, or client identity fallbacks. Check configuration at
request time, not build time. Implementation and local negative tests are complete; hosted verification is pending.

For hosted tests, require NODE_ENV=production, LEAD_SUBMISSIONS_ENABLED=false,
and LEAD_INTEGRATION_TEST_MODE=false. Reject nonempty Supabase and Turnstile
credentials and enabled lead/widget test flags. No database or Siteverify calls.
Authentication must precede context extraction. Use POST, exact Origin matching,
bounded input, constant-time token comparison, and no-store responses.
Only challenge-specific HMAC comparisons may be returned; never raw IPs,
secrets, or stable IP fingerprints. No diagnostic logging of these values.

## Local preparation

Use a separate ignored .env.diagnostic.local file, not .env.local or
.env.integration.local. Next.js does not automatically load this custom file.
Keep the activation flag false and origin blank until deployment approval.
Generate two independent local test secrets using Node crypto.randomBytes(32).
Never print, commit, upload to chat, or reuse them for hosted tests.
Do not import the existing .env.local into Netlify.

## Future hosted configuration (not authorized yet)

Use fresh site-specific secrets in the temporary Netlify project only, marked
secret and restricted to Functions scope if the free plan supports that scope.
Do not use shared team variables, NEXT_PUBLIC_ names, or netlify.toml for secrets.
If scope restrictions are unavailable, review exposure before proceeding.
Set the exact assigned HTTPS origin without a trailing slash, path, credentials,
query or fragment. Do not guess the hostname or accept wildcard origins.
Keep submissions and test flags false and provider credentials absent.
Check actual build and runtime configuration before enabling the diagnostic.

Netlify docs: https://docs.netlify.com/build/functions/environment-variables/
Next.js docs: https://nextjs.org/docs/app/guides/environment-variables

## Cleanup

After authorized compatibility testing, disable and remove the diagnostic,
revoke its hosted secrets, remove local diagnostic secret files, and verify
the temporary endpoint is inaccessible. Do not merge diagnostic-only changes
into PR #7. No production client identity approval follows from configuration alone.


## Local implementation review (2026-12-15)

Baseline feature/backend-integration: dbb9080726e30362c04310f45cb099253d643849.
At d3dfc5de93d28ddee0674a7818dc66f48cd89af6, the compatibility branch
was 19 commits ahead, zero behind, with 15 changed files. The lead routes,
production identity resolver, frontend, database migrations and Next config
were unchanged. PR #7 remained open and draft at the baseline.

Local terminal evidence: 474/474 tests across 14 files, typecheck, lint and
Next.js 16.5.1 production build passed. The build included the dynamic
diagnostic route but loaded .env.local; this is not a credential-free build.
The lockfile comparison found exactly four new records: @netlify/functions
7.0.0, @netlify/cache 4.2.3, @netlify/types 4.0.0, @netlify/runtime-utils
3.1.0; no existing non-root records changed or were removed. All four have
registry.npmjs.org URLs and SHA-512 integrity metadata. Fresh npm ci and
registry integrity verification remain pending. Existing ESLint peer range
warnings remain an unresolved tooling concern.

## Endpoint contract

POST /api/internal/client-context-check only; dedicated
x-taskflow-diagnostic-token header; exact Origin and request URL origin/path.
All five lead/widget/integration flags must be explicitly false and the seven
backend credential variables empty or absent. Authenticate before body reading,
recheck after reading, then extract getContext().ip without header fallback.
Body: one literal challenge field with 64 lowercase hexadecimal characters;
512 actual bytes maximum, two-second application read deadline, strict UTF-8.
No compressed bodies except identity encoding. Success JSON contains only
ok, family and fingerprint. Errors contain only ok:false (HEAD has no body).
All application-generated responses have Cache-Control: no-store.
The HMAC namespace is taskflow:diagnostic-ip:v1 followed by NUL, 32 challenge
bytes, NUL and normalized IP. The harness must generate a fresh random
challenge per comparison group; repeated challenges remain linkable.
No raw IP or secret may be returned or logged. No database or Siteverify calls.

## Credential-free local acceptance (pending)

Use a new directory populated by git archive of the reviewed commit, not
a copy of the working directory. Do not copy node_modules, .next, .env.local
or .env.diagnostic.local. Use a fresh process with backend/diagnostic variables
removed and explicitly false safety flags; set NEXT_PUBLIC_SITE_URL to
http://127.0.0.1:3100. Do not load any private env file. Verify no tracked
dotenv files except .env.example, install with npm ci --ignore-scripts,
verify package integrity, run tests/typecheck/lint/build. If installation or
build fails, stop rather than weaken the lockfile or security settings.
Start npm run start -- --hostname 127.0.0.1 --port 3100 only after a successful
build. Run node scripts/test-diagnostic-disabled.mjs against that local server.
This harness uses synthetic inputs and checks 12 HTTP responses. Stop the
server after testing. Manually verify landing page, board, pricing, FAQ,
privacy and disabled forms at desktop and mobile widths. Review generated
client assets for server-only identifiers and accidental credential material.
Do not copy real secrets into the isolated directory to perform a scan.

## Decision gate

No deployment authorized. Local acceptance requires the credential-free build,
fresh installation checks, HTTP smoke results, frontend review, secret exposure
review and final clean branch verification. A local pass does not prove
Netlify request context availability, IP authenticity, ingress spoof resistance,
adapter URL reconstruction, hosted concurrency or provider log privacy.
Before any hosted experiment, verify plan/billing constraints, exact assigned
origin, fresh temporary secrets, runtime scope and cleanup plan; require explicit
approval. Stop if trustworthy provider identity is unavailable. Never merge
diagnostic-only changes into PR #7 or enable public submissions.

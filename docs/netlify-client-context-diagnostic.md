# Temporary Netlify client-context diagnostic

Scope: spike/netlify-client-context only. This is not production authorization.
No deployment, real provider credentials, or database writes are required for environment preparation.

## Configuration contract

All five TASKFLOW_DIAGNOSTIC_* variables are server-only. The endpoint must reject
requests unless TASKFLOW_DIAGNOSTIC_ENABLED is exactly true, the origin is a
canonical HTTPS origin for the approved temporary site, and both secrets are
distinct 64-character lowercase hexadecimal strings. A canonical UTC expiration
must also be valid and no more than 60 minutes in the future. Reject secret reuse with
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
Keep the activation flag false and origin and expiration blank until separately
approved activation.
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
registry integrity verification subsequently passed (see final acceptance below). Existing ESLint peer range
warnings remain an unresolved tooling concern.

## Endpoint contract

POST /api/internal/client-context-check only; dedicated
x-taskflow-diagnostic-token header; exact Origin and request URL origin/path.
All five lead/widget/integration flags must be explicitly false and the seven
backend credential variables empty or absent. Authenticate before body reading,
recheck after reading (including unchanged expiration), then extract
getContext().ip without header fallback. Check expiration again before returning
a fingerprint.
Body: one literal challenge field with 64 lowercase hexadecimal characters;
512 actual bytes maximum, two-second application read deadline, strict UTF-8.
No compressed bodies except identity encoding. Success JSON contains only
ok, family and fingerprint. Errors contain only ok:false (HEAD has no body).
All application-generated responses have Cache-Control: no-store.
The HMAC namespace is taskflow:diagnostic-ip:v1 followed by NUL, 32 challenge
bytes, NUL and normalized IP. The harness must generate a fresh random
challenge per comparison group; repeated challenges remain linkable.
No raw IP or secret may be returned or logged. No database or Siteverify calls.

## Credential-free local acceptance procedure (completed)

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

No deployment authorized. The local acceptance requirements were satisfied as
recorded below; this is not approval to deploy. A local pass does not prove
Netlify request context availability, IP authenticity, ingress spoof resistance,
adapter URL reconstruction, hosted concurrency or provider log privacy.
Before any hosted experiment, verify plan/billing constraints, exact assigned
origin, fresh temporary secrets, runtime scope and cleanup plan; require explicit
approval. Stop if trustworthy provider identity is unavailable. Never merge
diagnostic-only changes into PR #7 or enable public submissions.


## Final local acceptance — M9.5.6.3.3.8 (2026-12-15)

Status: COMPLETE for local diagnostic implementation and review only.
All eight M9.5.6.3.3 subtasks are accepted. Hosted compatibility is not approved
or established.

Evidence and scope:
- Reviewed application archive: bbb267dc8ea32925d5e54c5ace478b47aa0e379e.
  The subsequent d48fdb7a36d0c66c3c67e5bfdd49fa9609c31c7b commit changed only
  the standalone smoke-test privacy heading assertion. The corrected script
  was copied into the isolated review directory and its SHA-256 file hash
  matched the repository copy; the application did not require rebuilding.
- User terminal evidence: fresh Git archive in E:/taskflow-netlify-compat-review;
  only .env.example present before install, no copied node_modules or .next;
  listed backend and diagnostic credentials removed from the process and six
  activation/test flags explicitly false. No private dotenv file loaded by
  the build. This does not certify the absence of arbitrary unrelated OS secrets.
- Node 24.13.0, npm 11.21.1; npm ci --ignore-scripts added 466 packages,
  audited 467 packages; npm audit reported zero vulnerabilities at verification.
  All four pinned Netlify package versions and registry integrity values matched.
  Existing ESLint 10 peer-range warnings from eslint-plugin-import,
  eslint-plugin-jsx-a11y and eslint-plugin-react remain open; no dependency
  changes or forced resolution were performed. The registry-check command
  emitted DEP0190 for shell:true with fixed arguments; avoid this pattern
  in future tooling.
- Credential-free regression: 474/474 tests, 14/14 test files, 4.43 seconds;
  typecheck, lint and Next.js 16.5.1 Turbopack production build passed.
  Cache Components and Partial Prefetching enabled; static generation 8/8;
  diagnostic, contact and waitlist routes dynamic.
- Actual local production HTTP: 12/12 smoke checks passed at 127.0.0.1:3100.
  Landing and privacy 200; all eight diagnostic checks 404; waitlist and
  contact POST 503; generic API responses, no-store and absence of CORS
  permission verified. No enabled diagnostic HTTP success was tested.
  The initial privacy assertion failed because the expected heading used
  different capitalization; corrected to Preview privacy notice. A Windows
  UV_HANDLE_CLOSING assertion accompanied the failed run, cause unestablished;
  it did not recur during the successful smoke run.
- User-confirmed manual frontend acceptance: 15/15 checks passed — landing,
  desktop 1440px, tablet 768px, mobile 375px, board creation/movement/removal/reset,
  monthly/yearly pricing, FAQ, privacy navigation, disabled waitlist/contact,
  no Turnstile widget and no unexpected browser console errors. These checks
  are operator-reported, not independently observed or automated browser evidence.
- Selected server-only identifiers and credential-pattern scan of .next/static
  JS/JSON/map/CSS returned no matches. This limited scan is not proof of
  absence of every possible secret representation or provider-side logging.
- Local server shutdown verified: process 20120 no longer existed and port
  3100 had no listener. Original development repository and private files
  were not copied into or replaced by the isolated review build.
- User terminal Git evidence at d48fdb7: clean working tree, diff --check
  clean, only .env.example tracked, local and remote spike synchronized.
  main cf0fc8afd8e344b60a171c9bfb76f953fba50fea and backend baseline above
  unchanged. Remote comparison before closure: 22 commits ahead, 0 behind,
  16 changed files, diagnostic-only scope; PR #7 open and draft at baseline.
  This closure is documentation-only; local synchronization of the closure
  commit is a housekeeping step, not a new application build.

Readiness decision: GO for completion of local preparation; NO-GO for
deployment, activation or production client identity integration without
separate explicit approval and hosted evidence. Next proposed milestone is
M9.5.6.3.4 (temporary hosted compatibility deployment preparation/approval).
Before deployment verify current legacy Free plan terms and cost limits,
official provider context trust guarantees, exact site origin, function
environment scope, absence of backend credentials, fresh temporary secrets,
and rollback/cleanup procedure. No paid upgrades or deployment initiated
during this review. Hosted runtime availability, ingress spoof resistance,
adapter URL reconstruction, actual concurrent context isolation, provider
buffering and log privacy remain unverified. Local mocked SDK tests cannot
establish those properties. Public submissions remain disabled; do not
merge the spike into PR #7.


## Diagnostic lifetime hardening — M9.5.6.3.4.5.1

Implementation added on the spike only; local regression acceptance pending.
TASKFLOW_DIAGNOSTIC_EXPIRES_AT is mandatory for enabled diagnostics.
Accept only the exact UTC format YYYY-MM-DDTHH:mm:ss.sssZ (24 ASCII characters),
validated by parsing and round-tripping to ISO. Reject absent, malformed,
normalized-invalid, expired or more-than-60-minute remaining lifetimes with
generic HTTP 404 before consuming the request body or accessing context.
The remaining validity interval is (0, 3600000] milliseconds, inclusive at
60 minutes and exclusive at expiration. The absolute deadline is checked
again after body reading, must match the initial authorization deadline,
and is checked before the successful response is constructed. No deadline
or credential is exposed in a response. Caller headers cannot set it.

This is an absolute wall-clock deadline, not a proof of credential issuance
time or a monotonic lifetime timer. A far-future misconfiguration is rejected
while more than an hour away but can become valid when it enters the permitted
window; clock rollback can also affect validity. Set a fresh deadline only
after activation approval, never extend an active experiment, and use a
short operator-supervised window (including build time). If the build consumes
the window, stop rather than extend old credentials. Expiration does not
revoke a secret or prevent provider invocation charges; it does not guarantee
that a response already constructed will reach a client before expiration.
Disable/delete the temporary project and verify old deploy URLs are inaccessible.
No actual hosted credentials or projects created. No deployment authorized.

The previously accepted 474-test credential-free build is historical evidence
for the pre-expiration code. Run focused authorization and route suites,
full regression, typecheck, lint, and a fresh credential-free production build
and disabled HTTP smoke tests before hosted readiness. The isolated environment
preflight must also remove TASKFLOW_DIAGNOSTIC_EXPIRES_AT from the process.
No changes to lead submission gates, production resolver or PR #7.

## Local lifetime hardening acceptance (2026-12-15)

M9.5.6.3.4.5.1: complete for local implementation and acceptance only.
Reviewed commit fd08bac0dc20144e5a75e6c5774a1596634642be.
Operator terminal evidence: focused authorization 88/88 and route 46/46,
full regression 516/516 across 14 files, typecheck, lint and build passed.
Fresh git archive extracted to E:/taskflow-netlify-lifetime-review; only
.env.example present before installation, no copied node_modules or .next.
Listed backend/diagnostic variables including expiration removed from process,
six safety flags explicitly false. npm ci --ignore-scripts installed 466
packages and audited 467, reporting zero vulnerabilities. Existing ESLint
peer-range warnings for import, jsx-a11y and react plugins remain unresolved.
Isolated regression 516/516 across 14 files in 5.01s; typecheck, lint and
Next.js 16.5.1 production build passed without a private dotenv file reported.
Static generation 8/8; diagnostic and lead routes dynamic.
Operator-reported local production HTTP smoke 12/12: landing/privacy 200,
eight disabled diagnostic checks 404 and both lead POST checks 503, using
existing harness. Selected client asset identifier/pattern scan returned no
matches, including expiration identifier; not an exhaustive secret audit.
Port 3100 listener absent after shutdown. No active hosted diagnostic tested.
All 13 local acceptance criteria met. Absolute wall-clock remaining-validity
limitations documented above still apply. No production trust approval,
all-scope credential exception or account-specific secret controls established.
No deployment, project creation, actual hosted credentials or lead activation
authorized. PR #7 remains open and draft at dbb9080. This closure changes
only documentation; local synchronization is housekeeping.

## Conditional risk acceptance — M9.5.6.3.4.5.2 (2026-12-15)

Operator explicitly accepted all five conditions: limited build-time exposure
of disposable diagnostic credentials; 30-minute operational window and
60-minute maximum remaining validity; mandatory secret marking/scanning and
backend credential isolation; shutdown, disposal and project cleanup; separate
approval for credential generation, creation, deployment and production
integration. This is a temporary experiment exception, not production approval.
Account-specific secret controls and inherited-variable isolation must be
verified before activation. No paid upgrade or actual credentials authorized.

## Hosted verification plan — M9.5.6.3.4.6

Planning only. Use the dedicated spike and separately approved temporary project.
Record actual commit, assigned HTTPS origin, deploy IDs, Node/npm/adapter
versions, runtime evidence and usage without recording raw IPs or secrets.
Initial deployment must have all six safety flags false, no diagnostic origin,
expiration or secret values, and all seven forbidden backend variables absent.
Inspect inherited team variables and effective configuration; no shared secrets.
Verify 12 disabled-state HTTP checks (landing/privacy 200, eight diagnostic
checks 404, both lead POSTs 503), no-store and absence of CORS permission on API
responses; verify frontend and selected client assets. Never submit real leads.
Inspect secret-marking/scanning controls before asking for activation approval.
No secret scan exclusions. Do not rely on prior documentation claims alone;
verify plan-specific capabilities and provider trust clarification.

After separate approval, configure fresh independent 32-byte disposable keys
and exact origin, canonical UTC expiration 30 minutes from configuration;
retain at least 10 minutes for testing after build. Never extend the deadline
or reuse keys. If build consumes the window, stop. Keep all five lead flags
false and backend credentials absent. Use a local bounded test harness,
manual redirects, HTTPS, short request timeout, no automatic retries, and no
logging of tokens, raw IPs or response fingerprints. Record comparisons only.
Use fresh random challenges per comparison group; same challenge for equality
tests, independent challenge for unlinkability check. Do not infer IP identity
from HMAC alone: use two independently established stable egress networks,
account for IPv4/IPv6 or NAT changes, and report inconclusive results honestly.

Test groups and planned application-level request ceilings (not quotas):
initial disabled smoke 12; active authorization/body/URL negatives 25;
baseline and cross-network comparisons 12; forwarding-header tests 24;
concurrency (two networks, batches <=4) 16; alternate deploy/function URLs 12;
post-expiration and shutdown checks 12. Total <=113 planned HTTP requests,
excluding browser assets and provider-generated invocations. Track actual
usage, retain total experiment ceilings of 15 build minutes, 1 GB bandwidth,
500 serverless and 500 edge invocations. These are operator thresholds, not
provider-enforced limits. Stop on unexpected success, context failure,
fingerprint mismatch within stable egress, secret exposure, unexpected
traffic, cost/plan change, deadline or resource threshold.

Expected active contract: valid POST 200 with only ok/family/fingerprint;
invalid/missing auth or origin 403; disabled/expired config 404; malformed
body 400, oversized body 413, unsupported media 415; unavailable context 503.
Provider-generated errors may differ and require investigation. Check
individual/combined/duplicate forwarding headers against same-network
baseline using reserved documentation IPs; never use real third-party IPs.
Compare same/different challenge and network fingerprints; verify synthetic
header values do not affect observed identity. Test alternate deploy URLs
and documented direct function ingress paths without following redirects
or sending credentials to other origins. Test expiry rejection only within
approved cleanup window; if cleanup must occur earlier, record not tested.
Concurrent responses must match the corresponding network baseline, not
cross over. Actual infrastructure behavior cannot be proven by mock tests.

Keep evidence to timestamps, status, response shape, family, boolean
comparison outcomes, versions and aggregate counts. No raw response dumps.
No production resolver integration until provider trust is adequately
established and hosted tests pass. Finite spoof tests cannot prove a general
security guarantee. If trust is unsupported or results ambiguous, stop.
Before deployment, review streaming reader robustness (including empty
chunks), prepare and locally test the hosted harness, finalize cleanup and
obtain explicit approval. No new runtime code is included in this plan.
PR #7 must remain open/draft at dbb9080; no lead activation or database writes.

## Hosted harness implementation — M9.5.6.3.4.6.1

Documentation read-back at 93dcc6e and branch matched blob df1021de9abf49b7dcdbec5e02a0def17d07ffce;
prior exact-comparison discrepancy cause unknown. Conditional risk acceptance
and plan present. Standalone scripts/test-diagnostic-hosted.mjs and native
node:test scripts/test-diagnostic-hosted.test.mjs added on spike only.
No arguments or --plan performs zero network calls. Future --execute mode
requires explicit operator approval and TASKFLOW_HOSTED_TEST_APPROVED=true,
TASKFLOW_HOSTED_TEST_ORIGIN and TASKFLOW_HOSTED_TEST_CONFIRM_ORIGIN matching
exact canonical https://taskflow-compat[-suffix].netlify.app origin (no
preview permalinks, paths, userinfo, ports or other hosts). Host pattern is
not proof of ownership: operator must verify actual assigned site before use.
Active/expired require TASKFLOW_HOSTED_TEST_TOKEN and canonical UTC
TASKFLOW_HOSTED_TEST_EXPIRES_AT; disabled mode requires both absent.
No HMAC key required. Active mode allows <=30 minutes remaining and checks
before each request and after response; expired mode only within five minutes
after deadline. Never use these switches until separately authorized.
Native HTTPS, TLS verification, no automatic redirects/retries, no pooling,
5s wall deadline, 1 MiB raw response cap, at most four concurrent requests.
Per-run ceilings disabled 12, active 40, expired 3; no persistent aggregate
counter. Track overall 113-request plan and resource thresholds separately.
Lead checks use intentionally invalid empty JSON, not valid lead submissions.
Report fixed labels/status/booleans, never raw network responses, exception
messages, credentials or fingerprints. On mismatch stop; already-started
requests may settle within their deadline. Same-network comparisons and
concurrency only: cross-network synchronized comparisons, alternate ingress
checks, forwarded host/proto probes and shutdown verification remain planned
operator-controlled tests, not implemented by this runner. No hosted execution.
Run node --check on both scripts, node --test scripts/test-diagnostic-hosted.test.mjs
and node scripts/test-diagnostic-hosted.mjs --plan locally. Synthetic transport
and mocked HTTPS tests require no external network; execution results pending.
No dependency/runtime application changes. Streaming robustness review and
full local regression still required before deployment readiness.

## Local hosted harness acceptance — M9.5.6.3.4.6.1 (2026-12-15)

All 14 local implementation acceptance criteria met. Operator terminal evidence:
44cd4ea synchronized, both syntax checks passed, both default and explicit
--plan modes reported no network requests, branch isolation and clean tree
verified. Initial standalone test run 12/13: synthetic transport omitted
Content-Encoding rejection, whereas harness correctly expected HTTP 415.
Test-only correction 3104608 mirrors unsupported encoding rejection and
asserts exactly 37 active-mode synthetic requests. Retest passed 13/13,
zero failures, 186.183 ms; syntax and diff --check passed, clean working tree.
Synthetic concurrency peak four verified by passing test. No actual hosted
requests or credentials. Existing 516 application tests are historical local
evidence; full regression remains scheduled for M9.5.6.3.4.6.3. Cross-network,
alternate ingress, forwarded host/proto and cleanup tests remain outstanding;
no provider authenticity guarantee follows from synthetic tests. Next review:
M9.5.6.3.4.6.2 streaming reader robustness, including empty chunks.
PR #7 independently verified open and draft at dbb9080. No project creation,
deployment, database changes or public lead activation authorized.

## Streaming robustness — M9.5.6.3.4.6.2

Source review identified potential nonprogressing zero-byte chunks and repeated
Promise.race subscriptions to one unresolved interruption promise. No hosted
vulnerability established. Reader now rejects empty/non-byte chunks with 400,
limits reads to 513 (512 one-byte data chunks plus EOF), preserves 512-byte
actual limit and 2000ms deadline, checks monotonic performance.now before
and after reads and before success. A single pending WHATWG reader.read is
unblocked by cancellation on timeout/abort; no repeated shared promise races.
Cancellation is idempotent and not awaited; rejection absorbed. Completed
streams are not cancelled. Timer, abort listener and reader lock cleaned up.
This relies on standards-compliant WHATWG streams; synchronous blocking
producer code or provider buffering cannot be preempted by application timers.
Empty chunks are intentionally rejected even if an adapter could emit them
legitimately; verify actual hosted behavior before acceptance. Added 12
reader test cases (expected 60 reader tests, 528 application tests total),
including fragmented limits, nonprogress, monotonic clock, cancellation and
cleanup. Local execution pending. No lead routes or dependency changes.
No hosted requests, credentials, projects or deployment authorized.

## Local streaming robustness acceptance — M9.5.6.3.4.6.2 (2026-12-15)

All 13 local acceptance criteria met at reviewed commit 7af005d.
Operator terminal evidence: typecheck and lint passed; diagnostic reader
60/60 (including all 12 new robustness cases), diagnostic route 46/46,
authorization 88/88; total focused tests 194/194, zero failures. Reader
suite duration 478ms, route suite 453ms, authorization suite 440ms.
The tests confirm fragmented byte boundaries, empty/non-byte rejection,
monotonic deadline, stalled-read cancellation and cleanup. Git diff --check
passed, targeted application/dependency diff empty, working tree clean.
Main cf0fc8a and backend dbb9080 unchanged. PR #7 independently verified
open and draft at dbb9080. Full fresh regression of expected 528 application
and 13 standalone harness tests, isolated production build and disabled-state
HTTP smoke checks remain pending under M9.5.6.3.4.6.3.
Hosted buffering, legitimate empty chunks, standards-compliant cancellation
and infrastructure context authenticity remain unverified. No hosted requests,
credentials, creation, deployment or public lead activation authorized.
This closure is documentation-only; synchronization is housekeeping.

## Final local regression acceptance — M9.5.6.3.4.6.3 (2026-12-15)

All 18 local acceptance criteria met. Operator evidence: isolated Git archive
at d3e055ef97dd45ab2dee29c06c5dcea9e449713c, SHA-256
407202C7B5E2635C6432EF97FB1DE2AC4B374FC9A0968931CAA46AC967AA5853,
extracted to E:/taskflow-netlify-final-review. Only .env.example present,
no copied dependencies or build output. Listed backend/diagnostic/harness
variables cleared; six safety flags false. Node 24.13.0/npm 11.21.1;
npm ci --ignore-scripts installed 466 packages, audited 467; lockfile
unchanged, npm audit zero reported vulnerabilities. Existing three ESLint
peer-range warnings remain. Initial Vitest run had 528 passing assertions
but failed discovery of the native node:test suite. Correction 4b4d2d0
excludes only that file in addition to Vitest default exclusions; no runtime
or dependency changes. Corrected config copied to isolated workspace,
source/target SHA-256 both
3841342AB1D39AE4A4DC6C6CE2CCB9013D1A6E27DD281AB7CDF0308DEFFEBE93.
Retest: 528/528 Vitest tests in 14/14 files (4.57s), 13/13 native tests
(194.2937ms), total 541, zero failed suites. Typecheck and lint passed.
Both plan-only modes verified. No hosted execution. Prior isolated production
build passed without private dotenv files reported, static generation 8/8,
three dynamic API routes. No rebuild required for test-discovery-only fix.
Local HTTP smoke checks 12/12 (diagnostic 404, lead APIs 503), selected
client scan 13 assets/18 patterns with zero matches, port 3100 shutdown
verified. Operator explicitly confirms all 15 manual frontend checks passed.
These are local/operator observations, not independent hosted measurements.
Targeted runtime/dependency diffs empty and working tree clean. PR #7
independently verified open and draft at dbb9080; spike at 4b4d2d0 before
closure. Hosted verification preparation is locally complete, not authorization
to deploy. Provider trust, actual hosted behavior, secret controls, alternate
ingress and cross-network checks remain outstanding. Next: cleanup and
rollback planning M9.5.6.3.4.7. No project, hosted credentials or deployment.

## Cleanup and rollback strategy — M9.5.6.3.4.7 (2026-12-15)

Planning only. Before creation record the four existing projects and account
usage; once separately authorized creation occurs record exact temporary
project ID, team, assigned origin, linked repo/branch, deploy IDs, permalinks
and documented direct ingress paths. Never identify a deletion target by
name alone. Protect existing projects, shared GitHub app authorization,
repository/branches/PR #7, Supabase, Vercel, local DB volumes and review archives.

On any unexpected lead success, credential exposure, identity mismatch,
provider context failure, deadline, cost or resource threshold: stop tests,
disable the exact temporary project, stop builds and cancel queued/in-progress
deploys. For an ordinary non-security regression only, separately approved
rollback to a verified credential-free deploy is optional; do not restore an
enabled deploy. Locking publication alone still allows builds. Stopping builds
does not remove existing deploys or prevent manual uploads. Disable first for
security failures; do not redeploy merely to remove credentials.

Remove only project-specific disposable variables (all contexts), keep safety
flags false, remove any experiment hooks and prevent further deploys. Preserve
sanitized results, versions, IDs and usage before deletion; no raw logs,
tokens, fingerprints or IPs. Obtain explicit approval for permanent deletion
of exact temporary project; do not delete team/account or other projects.
Confirm deletion controls in actual UI; no deletion attempted in planning.
Verify dashboard absence and bounded credential-free probes of recorded
primary/permalink/alternate/direct URLs, no redirects followed. An application
404 alone or transient network failure is not proof of removal. Unexpected
reachable application or ambiguous responses block closure; escalate to
provider support, never transmit old secrets to a possibly reassigned host.
Do not rely on automatic retention or on removal of dashboard variables:
functions use deployment-time values; latest published deploy cannot be
deleted individually. Removal is not proof of provider backup/log erasure.

Clear temporary harness process variables and remove only explicitly identified
disposable hosted credential files if created. Do not delete existing local
.env files or archives; filesystem deletion is not guaranteed secure erasure.
Check four original projects remain present and existing site availability,
Legacy Free/no paid changes, usage delta and no queued experiment builds.
Usage may lag; deletion does not refund consumed build minutes. Recheck
PR #7 open/draft at dbb9080 and preserve spike as evidence. Revoke only
experiment-specific access if needed, never uninstall shared GitHub app.
No hosted actions authorized by this plan. Cleanup execution and actual
provider controls remain unverified. Official references checked:
https://docs.netlify.com/manage/projects/disable-project/
https://docs.netlify.com/build/configure-builds/stop-or-activate-builds/
https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/
https://docs.netlify.com/build/functions/environment-variables/

## Conditional account preflight acceptance (2026-12-15)

M9.5.6.3.4.8 readiness decision: GO for local preparation; conditional GO
for initial credential-free deployment only after pre-build isolation and
separate explicit approval; NO-GO for diagnostic activation, production
client identity integration and public lead activation. M9.5.6.3.5.1 account
preflight reviewed. Operator screenshots: Narendra team Free Legacy, no
saved payment card, 0/300 build minutes, 0/1 concurrent builds, bandwidth
overview 946 KB vs detailed 1.1 MB (use larger baseline; periods differ),
no reported Serverless or Edge Function requests in selected time range.
Four existing projects visible: narendra-koya-web-development-service,
googlekeepcloneproject, game-project-whack-a-mole, githubwrapper. No
temporary project visible. Team shared environment feature locked to paid
plans; this does not prove absence of inherited values. GitHub installation
shows only two selected repos, taskflow and narendra-koya-web-development-services;
public read-only access remains possible. Support question reported unanswered.
Account-specific Function entitlements not directly displayed.

Operator explicitly accepted five conditions: account-wide Legacy Free
suspension risk; operational resource thresholds and monitoring limitations;
no payment method, paid services or migration; verify effective environment
isolation before first build; no creation, credentials or deployment authorized.
Official Legacy pricing and FAQ reviewed December 15, 2026:
https://docs.netlify.com/manage/billing/billing-for-legacy-plans/legacy-pricing-plans/
https://docs.netlify.com/manage/billing/billing-for-legacy-plans/billing-faq-for-legacy-plans/
Legacy FAQ specifies account-wide pause for non-build metered limits and
upgrade for recovery; general paused-project documentation also mentions
next-cycle recovery. Do not assume free recovery given conflicting guidance.
Keep existing 15 build minute, 1 GB, 500 Serverless, 500 Edge, 113 direct
request, four concurrent request ceilings and zero additional cost.
Risk acceptance is not a provider-enforced cap or proof of entitlement.

## Initial credential-free deployment configuration plan

Planning only. Proposed team Narendra, project taskflow-compat (availability
and ownership unverified), repo NarendraKoya999/taskflow, production branch
spike/netlify-client-context. Repository root, npm run build, .next publish,
default functions/package directories, automatic OpenNext adapter; record
actual adapter and build commit. Build NODE_VERSION=24.13.0, NPM_VERSION=11.21.1,
AWS_LAMBDA_JS_RUNTIME=nodejs24.x as planned; actual versions must be verified.
No dependency overrides, no global NODE_ENV setting, no credentials imported.
All six safety flags explicitly false: LEAD_SUBMISSIONS_ENABLED,
LEAD_INTEGRATION_TEST_MODE, NEXT_PUBLIC_LEAD_FORM_TEST_MODE,
NEXT_PUBLIC_TURNSTILE_WIDGET_TEST_MODE, TURNSTILE_TEST_MODE,
TASKFLOW_DIAGNOSTIC_ENABLED. NEXT_PUBLIC_SITE_URL exact actual assigned HTTPS
origin, not guessed. All seven backend variables and four diagnostic
origin/auth/HMAC/expiration variables absent; hosted harness variables and
any other sensitive inherited values absent. No custom domain, paid addons,
hooks, scheduled tasks, previews or branch deploys. Public site exposure
expected on Legacy Free, not private. Initial import can trigger publication;
verify all effective variables and branch settings before final publish action.
If the UI cannot establish exact assigned origin, environment isolation or
safe build controls before first build, STOP; review a separately approved
no-build creation/configuration route rather than accepting defaults.
No actual creation, import, credentials, build or hosted tests authorized.
Before separately approved execution reconfirm current usage, repo revision,
project identity and emergency disable controls. Capture sanitized settings.
After separately approved disabled build, stop further builds and verify
12 HTTP checks and frontend; no active diagnostics or production integration.
Official setup references:
https://docs.netlify.com/manage/projects/add-new-project/
https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/
https://docs.netlify.com/build/functions/configuration/
https://docs.netlify.com/build/configure-builds/manage-dependencies/
PR #7 remains open/draft at dbb9080; no runtime changes in this record.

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
request time, not build time. Implementation and negative tests are pending.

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

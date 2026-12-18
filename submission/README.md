# Protected form candidate

The staging rehearsal used isolated hosted resources. The following commands run offline. Public preview remains disabled. Run from the repository root after npm ci.

    node submission/build.mjs
    node submission/test.mjs
    npm run test:unit
    npm run test:database

The offline test loads both generated modules under Node. It substitutes a fake Worker environment, a local SDK import for Deno’s npm import, simulated Siteverify and a PostgREST transport backed by an in-memory PostgreSQL database with the repository migrations. No hosted credentials or submissions are used.

## Request path

The live client can POST JSON to an explicitly configured Worker. It omits credentials and rejects redirects. Only the Cloudflare public ingress should supply CF-Connecting-IP. Disable preview URLs and keep untrusted same-zone Workers away from this route. Confirm header integrity and IP normalization on the actual ingress before release. The relay signs the action, timestamp, pseudonymous visitor and exact body. Supabase rejects unsigned or stale requests before reaching the original form handlers. Browser headers never establish successful verification. The bundler substitutes the verified visitor hash for the Netlify-only identity adapter, disables test access and pins the database project.

The existing form handlers run fresh Siteverify for the expected action and hostname, redeem a fingerprint once, take visitor and global slots and insert only validated fields. These are separate database calls. Failed writes may consume slots. Never retry uncertain writes automatically. The hosted rehearsal endpoint is unrelated and should stay disabled.

## Release restrictions

- No deployment is part of these commands. Obtain approval before provisioning or sharing credentials. Check free allowances and abuse controls for both services. Invalid requests still cost invocations. Review privacy disclosures for the Worker processing form data.
- Worker candidate in build/submission/worker/index.mjs requires Node compatibility, exact TASKFLOW_RELAY_ORIGIN on the controlled taskflow-submit subdomain of workers.dev, a SUBMISSION_LIMIT rate limiter binding and a private TASKFLOW_RELAY_KEY. Start with TASKFLOW_RELAY_ENABLED false. Never put the key on Netlify. Confirm the account owns the exact hostname before using it.
- Supabase candidate in build/submission/supabase/index.mjs requires the matching relay key, a distinct TURNSTILE_REPLAY_HMAC_SECRET (both independent random 32-byte values encoded as lowercase hex), TASKFLOW_PRODUCTION_TURNSTILE_SECRET and a server-only TASKFLOW_DB_KEY. Project secrets are shared across its Edge Functions. Review access before configuration. The function uses signature authentication instead of a user JWT. Keep TASKFLOW_SUBMIT_ENABLED false. Require current retention and backup checks before setting LEAD_RETENTION_READY.
- First prepare a separately pinned staging copy with isolated credentials, addresses, test data and widget. Exercise CORS, browser errors, secret isolation, spoofing, valid and expired signatures, concurrent replay, abuse limits, ambiguous writes and deletion. The production build pins both hosts and cannot serve as staging.
- The existing live packaging gate still applies. With NEXT_PUBLIC_TASKFLOW_RELAY_ORIGIN set to the reviewed Worker origin, the live candidate omits the Netlify function. Without it the legacy live package is unsuitable for this account. Never publish either before explicit release approval. Preview ignores this setting. For rollback disable Supabase submissions and the Worker, then restore the disabled preview.

## Local Playwright check

Run `npm run test:worker` with Playwright Chromium installed or CHROMIUM_PATH pointing to a compatible Chromium binary. This creates a separate synthetic export under build/worker-fixture. Never deploy this directory.

The browser uses the packaged form UI. Requests are intercepted locally and dispatched to the bundled Worker and server handler. The test checks missing consent, normalized duplicate signup, verification and database outages, throttling, successful recovery and the exact saved contact fields. The database is discarded on exit. No external form traffic is allowed.

The simulated widget, injected visitor address, rate limiter binding, server runtime and network transport still need separate verification on staging. Playwright interception alone cannot certify real cross-origin preflight handling.

## Isolated staging preparation

Run `npm run test:staging-worker` to compile the two staging handlers and run Chromium against an intercepted test page with a disposable database. The fixture hostname is only for offline use. Never deploy the output of this test directly. The staging build selects staging.mjs at compile time. Both handlers restrict submissions to the fixed fictional values and the server checks the staging Supabase project. This does not change the older staging/ site.

For an approved hosted rehearsal, confirm the account is Workers Free, verify ownership of the exact Worker hostname and check that rate limiter namespace 782013 is unused. Build with `node submission/build.mjs --staging` and regenerate the page with `node submission/stage-page.mjs https://taskflow-submit-staging.ACCOUNT.workers.dev` using the verified lowercase account subdomain. Review build/submission-staging/worker/wrangler.json. The relay starts disabled. Never publish the worker/ or supabase/ directories as static files. Only public/ is for the staging Netlify project. Preserve its previous deployment for rollback.

Use the staging project trmbwyumdxbkqjpkbfsh and function taskflow-submit-staging. Use TASKFLOW_STAGING_TURNSTILE_SECRET, separate staging-only relay and replay keys and a staging-only database key. Do not copy production settings. Keep the server switch off until the temporary supervised window. Confirm origin restrictions, real preflight, CPU usage, test records and rate limits, then disable both switches and restore the prior staging site. The contact test can add one fictional row per successful request. Check existing counts before testing. Do not erase prior data.

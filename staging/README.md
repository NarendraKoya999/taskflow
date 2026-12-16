# TaskFlow staging review

This folder preserves the fictional contact and waitlist tests at https://taskflow-staging-by-narendra.netlify.app/. It is independent of the root Next.js app. No production release is configured here.

## Checks

From the repository root with Node 24, run these separately.

- `node --test staging/test.mjs` exercises both Netlify relays offline with mocked upstream responses. It checks the rate limit configuration. Actual enforcement requires a hosted test.
- `node scripts/monitor.mjs` makes three public GET requests and fails if either preview form is enabled or if the home, privacy or missing-page responses change unexpectedly. The GitHub Actions workflow in .github/workflows/monitor.yml schedules this at 04:23 UTC (09:53 India time) daily once on the default branch with Actions enabled. Check the Actions tab for failures and enable workflow failure notifications in GitHub. The script itself sends no messages.

## Deployment boundaries

Only the staging Netlify project uses this folder as the project base. Publish public/ and bundle netlify/functions/ together. The canonical staging host uses the production context of that separate project. Preview URLs are rejected. Never publish the repository root as a static directory.

The Netlify functions accept only fixed fictional data. Netlify applies per-IP limits over 60 seconds, two requests for contact and three for waitlist. Blocking can lag. The empty contact connection check also consumes a request. Supabase counts a shared test identity across all visitors. Its staging endpoints can be reached directly, so Netlify limits alone cannot protect them.

The three Deno entrypoints mirror the deployed staging functions. The contact and waitlist handlers use distinct Turnstile actions. The earlier verification-only handler does not save records. These endpoints use Turnstile validation with gateway JWT verification off. The widget secret stays in Supabase under TASKFLOW_STAGING_TURNSTILE_SECRET. Never copy service keys into the browser or Git. The root TypeScript check excludes this separate Deno runtime.

The SQL files are historical snapshots already applied in staging. Do not replay them on existing databases or copy them into production migrations. They depend on the base TaskFlow schema, quotas, token redemption and pg_cron. Cleanup deletes active submissions older than 30 days. The owner-only erasure function assumes the requester has already been verified.

## Recovery and limits

The 2026-12-16 rehearsal switched staging from 6b2258573bd60a6f1ae104f3 to 6b2241bc03cc5cab60ef4ca3 and back. Check for the Connection check control on the restored contact page and verify both functions. Netlify rollback does not restore Supabase. The two fictional records were restored into temporary tables only. No independent full database restore was demonstrated.

Keep real submissions disabled. Live collection requires separate review of retention, recovery, monitoring, visitor identification and production credentials.

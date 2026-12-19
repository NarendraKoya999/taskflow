# TaskFlow release and incident guide

## Preview and rollback

Build from a clean checkout using the README. Keep the Git commit ID, generated archive and test results together. The preview artifact contains only build/release/public. Never upload the repository, build/fixture, environment files or function directory using Drop. Netlify Drop does not track GitHub. For an approved static update, upload the contents of the public directory to the existing project taskflow-by-narendra and verify the same hostname, privacy, 404, task board, disabled forms and crawl files. Do not create a second site. Keep the previous published deploy available for rollback.

The daily browser check defaults to preview. Only at approved cutover set the GitHub Actions repository variable TASKFLOW_MONITOR_MODE to live. On rollback reset it to preview and rerun the monitor. This variable changes expectations only. The browser blocks submissions and third-party requests, including Turnstile, so this checks the rendered controls without testing writes. For a manual browser check after installing dependencies and Chromium use node scripts/monitor.mjs --browser in preview or node scripts/monitor.mjs --expect-live after launch.

Run node scripts/monitor.mjs for a read-only production check. The scheduled workflow runs at 04:23 UTC when installed on the default branch and Actions is enabled. It checks the homepage, expected form state, privacy page and 404. The repository owner should check Actions failure notifications. The preview build workflow uses no production secrets and never publishes. Confirm free usage and spending limits before enabling automation. Review Netlify and Supabase usage weekly and on provider alerts. At 75% of any allowance investigate the source and suspend unnecessary builds. At 90% stop nonessential activity and disable collection. Other sites share the Netlify account.

## Live collection gates

For the signed Worker candidate follow the [contact retry release review](CONTACT-RETRY.md) and [Worker instructions](../submission/README.md). These replace the Netlify function deployment steps in items 4 and 5 for that candidate. The security checks and owner approval still apply.

1. Keep the existing preview public. Confirm the customer-facing purpose, a monitored deletion mailbox and proposed 30-day active retention. Test a request from an independent mailbox. Explain provider retention separately. Never store actual submission data in project issues, logs or test evidence.
2. Use an isolated project and origin for provider acceptance. The production origin is intentionally pinned in the package script, site module and crawler files. Use a separate test checkout with the isolated origin and separate credentials. Never point a test at the live database. Use the actual Netlify production context on the isolated site. Deploy previews must reject writes.
3. Check the five historical migrations and privileges. Do not replay hosted migrations. Review supabase/review/lead-retention.sql with the owner. It creates two owner-only functions and schedules daily cleanup. Review existing records, backup and impact before separately authorizing application. After approval, verify the schedule in the Cron dashboard, test expiry and confirm fresh rows survive. Only then set LEAD_RETENTION_READY. For a verified deletion request use a bound parameter for taskflow_private.erase_verified_email, check both tables and record completion without storing the address in logs. Resolve backup retention and deletion replay before restoring any data.
4. Configure a real Turnstile widget restricted to the approved hostname. Public build inputs are NEXT_PUBLIC_TURNSTILE_SITE_KEY, NEXT_PUBLIC_SITE_URL and NEXT_PUBLIC_PRIVACY_EMAIL. With explicit release approval set LEAD_RELEASE_APPROVED=true for npm run package:live. The build does not deploy. Only production-scoped function settings may hold SUPABASE_SECRET_KEY, SUPABASE_URL, TURNSTILE_SECRET_KEY, RATE_LIMIT_HMAC_SECRET and TURNSTILE_REPLAY_HMAC_SECRET. Use independent 32-byte hex secrets. Set TASKFLOW_SITE_ID and NEXT_PUBLIC_SITE_URL in the function runtime too. Omit all test flags and tokens. Never include real keys in chat or source.
5. Deploy build/release/public and build/release/functions together with a Functions-capable Netlify deployment targeting the verified project. No Drop upload for live mode. Check the packaged function paths, Node runtime, native client IP and production context. The runtime also requires LEAD_SUBMISSIONS_ENABLED=true. Confirm the disabled response first. Enable only on the isolated acceptance site for tests. Check valid waitlist, duplicate indistinguishability, missing consent, contact insert, invalid challenge, cross-route reuse, quota, outage, cleanup, anonymous read denial and no sensitive logs. Use fictional data. Record counts and statuses only.
6. Rehearse recovery. Obtain separate operator approval for cutover. Use the verified public host and production settings, update the monitor invocation to --expect-live and confirm the privacy notice and kill switch. Check real browser accessibility, provider health and usage. A green CI run alone does not authorize collection.

## Outage or unwanted submissions

Stop intake first. Republish the previous static deploy and disable the function setting, redeploying if required. Verify the active and older reachable function URLs cannot write. Revoke compromised secrets if necessary. Preserve request IDs, timestamps and error codes only. Assess data exposure, notify the owner and follow the applicable incident process. Reopen only after cause, fix and regression evidence are recorded.

## Recovery

Before allowing public writes, confirm backup availability for this Supabase plan. Arrange encrypted access-controlled backups with the approved retention window. Keep secrets and exports outside GitHub. Restore only into an empty isolated environment. Verify migrations, grants, RLS, lead counts, deduplication and scheduled cleanup. Disable outbound integrations during recovery. Apply intervening deletions and expiry before reconnecting. Record actual recovery time and backup age, discard test copies securely and obtain approval before any production replacement. If a reliable recovery route is unavailable at zero cost, keep the static preview.

## Encrypted lead backup and recovery rehearsal

This optional manual workflow covers only the waitlist and contact tables. It does not copy Auth, Storage, roles, scheduled jobs, rate counters or token history. Preserve the matching reviewed schema and application revision separately. The maximum uncompressed snapshot is 32 MiB. Stop and review the design before exceeding it.

1. On a trusted encrypted workstation use Bash, Node 24, npm ci and PostgreSQL psql. Work from the repository root. Run node scripts/test-backup.mjs with synthetic records first. Never use a public runner for real data.
2. Before connecting, have an operator verify the exact project and configure a private PostgreSQL service named taskflow_backup with sslmode=verify-full, trusted CA, and access to read all rows of just these two tables. Use a protected password file outside this repository. Browser roles and the insert-only application access are insufficient. Confirm independent counts to detect partial visibility. Do not weaken row security.
3. Choose a long unique random passphrase in a password manager, held separately from the archive. Loss of the passphrase means loss of recovery. Use a private directory outside the project and a new filename each time. The following example assumes the directory exists.

```bash
export PGSERVICE=taskflow_backup
archive="$HOME/Private/taskflow-$(date -u +%Y%m%dT%H%M%SZ).tfenc"
bash scripts/backup.sh save "$archive"
bash scripts/backup.sh check "$archive"
```

4. The tool encrypts in memory with AES-256-GCM and scrypt, tests a disposable restore before saving, and refuses to overwrite files. Compare restored counts with the source at the snapshot time. Keep the prior verified copy until the new one passes. Copy only ciphertext to an approved independent private location and run check on that copy too. On failure quarantine any partial file and investigate. Never share credentials, archives or personal records in chat, GitHub or logs.
5. For a rehearsal after deletions, supply a protected file of verified addresses, one per line, as the final argument to check. Prepare it on encrypted storage from an approved deletion record, then remove the temporary list under the agreed policy. Without that file no individual deletion requests are replayed. The check applies 30-day expiry in memory and reports counts only. It never writes to hosted tables.
6. Agree on backup expiry, deletion tracking, storage, owner and frequency before collecting leads. A daily copy could lose up to a day of submissions if successful. No schedule is installed. Rehearse a hosted restore separately in an approved empty environment before launch. Reconcile all deletions and expired data before making any restored service available. This tool deliberately has no production restore command.

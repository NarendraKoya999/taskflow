# Contact retry release review

**Decision on 18 December 2026** — Keep public collection disabled. This branch proposes a release. It does not authorize a production migration, configuration change or deployment.

## What was verified

A hosted staging page sent a fictional contact twice with the same UUID and separate security checks. Both handler responses were HTTP 201. The database API returned 201 for the insert and 409 for the duplicate. The contact count went from three to four, with one row for the test ID. Both submission switches were closed and the temporary page was removed.

The hosted page deliberately reused one test ID. The normal staging page generates a new ID on each run. To repeat the hosted check, use a fresh UUID v4 shared only by the two test attempts. Verify zero matching rows before starting, two successful responses and one matching row afterward. Use fictional data only. A normal page refresh does not simulate an unchanged retry in the actual application.

The hosted rehearsal used a time-limited staging handler and a staging database credential adapter. The production build requires its own configuration. Hosted results do not certify the production build or the Windows backup installation.

## Review the migration before any production change

[Proposed SQL](../supabase/migrations/20261218090000_contact_submission_id.sql) adds one nullable UUID column and a named unique constraint. PostgreSQL permits multiple NULLs, so historical rows stay intact. No backfill, data deletion, grants or policy changes are needed. Building the unique index can block writes. Review table size and plan a short maintenance window. Verify the existing hosted migration history first. Do not replay historical migrations or apply this change twice.

1. Confirm a recent encrypted backup, the independent copy and a restore into an empty isolated database. Include the new migration in the restore environment. Check that new IDs survive restore and older records without IDs still load. Reconcile deletion requests and retention before any recovery.
2. Obtain separate owner approval for the production SQL. Keep both switches off. Apply only the reviewed migration through the approved migration process. Verify the column, named constraint, unchanged count, row policies, restricted grants and cleanup jobs. Use the following read-only checks before and after.

```sql
select count(*) from public.contact_inquiries;
select data_type, is_nullable from information_schema.columns
where table_schema = 'public' and table_name = 'contact_inquiries'
  and column_name = 'submission_id';
select conname, convalidated, pg_get_constraintdef(oid)
from pg_constraint where conrelid = 'public.contact_inquiries'::regclass
  and conname = 'contact_inquiries_submission_id_key';
```

3. Review the signed Worker configuration, separate production keys, provider allowances, abuse limits, monitored deletion mailbox and privacy notice. Verify the release uses the Worker origin and contains no legacy Netlify handler. Keep the disabled preview available. Old contact clients without a UUID receive HTTP 400.
4. Run npm run test:unit, npm run test:database, node scripts/test-backup.mjs, npm run test:worker, npm run test:staging-worker and npm run test:forms. Confirm the preview still blocks both forms. Complete the remaining [operations checks](OPERATIONS.md), including a hosted rollback rehearsal. Obtain separate approval for public activation.
5. If checks fail, disable Supabase submissions and the Worker, restore the disabled preview, and verify both endpoints reject requests. Leave the additive column and constraint in place so stored IDs are preserved. Investigate before reopening.

## Limitations

Each retry still needs a fresh challenge and consumes quota. Only the named uniqueness conflict is acknowledged as an existing submission. A repeated ID cannot update the original message. Clients must generate a fresh ID after editing. Closing or reloading the form loses the pending ID. The feature does not deduplicate independent submissions with the same text.

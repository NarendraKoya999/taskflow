# V2 local backup/restore drill

Run from the isolated repository root with the pinned Supabase CLI function and the disposable Docker stack already healthy:

`& .\v2\integration\run-local.ps1 -BackupRestore`

## Scope and safety

- The gate checks the expected local Docker context, project and ports. It creates two fresh random-name databases in the local PostgreSQL container using template0. It does not copy, dump, reset or modify the application database. It only uses the postgres maintenance connection to create/restrict/drop those exact databases.
- Both databases are non-API fixture databases; direct CONNECT is revoked from PUBLIC, anon and authenticated. Minimal fictional auth.users IDs and auth.uid mimic ownership. These do not contain passwords, tokens, emails or real Supabase Auth state.
- It applies the same workspace and account deletion SQL to the fixture. The custom-format pg_dump archive is placed in a unique temporary directory, SHA-256 verified and restored using pg_restore in a single transaction. The archive is synthetic and deleted after the exercise, including on normal failure.
- The test deletes one fixture account after creating the backup. A separate in-memory deletion receipt is replayed against the restore before any simulated user read. It then checks exact surviving records, ownership, constraints, grants, deleted identity denial and RLS. The fixture databases are removed on completion. If cleanup fails, the gate reports only the exact synthetic database name and requests review; do not reset the stack.
- The elapsed recovery duration starts at pg_restore and ends after deletion reconciliation and access checks. It is a synthetic drill measurement, not a guaranteed production RTO. It does not measure RPO, backup scheduling, off-host disaster survival or hosted retention.

## Before a hosted pilot (separate approval)

1. Select an isolated hosted V2 environment; verify plan-specific backup/PITR availability, schedule, retention, cost and encryption. Never use V1 backups or restore against V1. Storage objects, hosted Auth, SMTP, secrets, functions and roles require separate restoration checks.
2. Define deletion-ledger durability, restricted access and retention. A deletion must be recorded independently from any restorable database snapshot before reporting it complete. The ledger must survive the same disaster as the primary DB. Reconcile deletions from the backup point to recovery cutover, and verify completeness; a missing/unavailable ledger blocks reopening traffic. The local receipt is illustrative, not this implementation.
3. Restore into an isolated destination with client access disabled. Verify schema/migration parity, ownership, exact counts, constraints, roles, Auth, session revocation, fresh sign-in, privacy and backup deletion policy; review data after replaying all deletion receipts. Never expose an unreconciled backup to clients.
4. Measure recovery end-to-end with representative volumes, including backup retrieval, restoration, reconciliation, validation and controlled cutover. Agree actual acceptable RPO/RTO with the owner, rather than treating proposed 24h/4h as proven.
5. Document backup access, tested cleanup and deletion of expired backups; approve operations and privacy policy before real-user data collection.

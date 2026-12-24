# Durable account deletion ledger — local synthetic contract

Scope: proof of the restore-reconciliation mechanism, not a live deletion endpoint or hosted storage deployment. Do not use with real users.

## Protocol

1. Verify the authenticated owner, current password, exact deletion confirmation, server authorization and reauthentication. Serialize deletion and restore operations; disable access during restore.
2. Before irreversible deletion, persist an authenticated intent in an independently retained journal and witness; both must acknowledge and be read back. If any write is uncertain, fail closed. An intent alone never authorizes reopening a restore.
3. Perform trusted Auth hard deletion and check cascaded rows plus session revocation. Only after authoritative confirmation append the completion and retain the authenticated latest witness/checkpoint outside the restorable database. If the deletion result is uncertain, leave the intent outstanding and stop; a trusted operator must reconcile actual status.
4. Restore into a fresh isolated destination. With deletions quiesced, obtain the latest trusted checkpoint from the independently retained source, validate both histories and reconcile every retained completed owner tag against the restored inventory, including deletions older than the backup. Refuse missing, mismatched, rolled-back, tampered, truncated or pending histories. Re-run idempotently and validate exact surviving data, auth, permissions and stale-session denial before any cutover.

The local proof uses HMAC-chained JSONL with a per-ledger namespace, pseudonymous HMAC UUID tags, strict state transitions, an exclusive single-writer lock, file sync and a separately appended authenticated witness. No raw owner IDs, emails, passwords, tokens or task content are logged. Tags are still sensitive pseudonymous data, not anonymous data. The secret and latest witness must be independently protected; a stale journal *and* stale witness cannot be detected without the externally trusted current checkpoint. No automatic recovery on partial writes or stale lock. File sync is not cross-machine durability, directory-entry crash safety, access-control verification, or a hosted storage contract. A retained checkpoint must be maintained by a trusted authority distinct from the archive. The local drill uses separate temporary directories on the same host, synthetic IDs, and an in-memory key; it tests reopening service objects, not power-loss survival or process-crash recovery.

## Verification

From the isolated sandbox (Windows), with disposable Supabase running:

```powershell
node --test v2/tests/deletion-ledger.node.mjs
function supabase { & npx.cmd --yes supabase@3.8.0 @args }
& .\v2\integration\run-local.ps1 -DeletionLedger
```

The latter reuses the isolated two-database restore drill, but records/readbacks an intent before deletion, blocks reconciliation while incomplete, completes only after source readback, restores the synthetic archive, reconciles against independently retained ledger state and verifies restored RLS, grants, FK and stale identity denial. It also checks idempotency and corrupted witness rejection. It never modifies the local application DB, existing migrations or hosted resources. Only the synthetic databases and unique temporary directories are cleaned up.

## Before enabling a real endpoint

- Choose and verify independently durable off-host journal and witness storage, actual conditional writes, transaction/concurrency guarantees, access control, encryption, key custody/rotation and disaster recovery evidence. No provider/cost choice is made here.
- Bind namespace to a specific approved project; establish retention horizon covering every recoverable backup, with appropriate privacy policy and protected deletion metadata. No retention period or legal compliance claim is established.
- Integrate with the trusted server deletion endpoint, verify intent before destructive action, make uncertain failure recoverable without reauthorizing the wrong identity, test simultaneous requests and process failure, full Auth and backup restoration.
- Confirm access is disabled through reconciliation and controlled cutover. No real accounts, deployment or provider writes until separately approved.

Supabase backup capability reference: https://supabase.com/docs/guides/platform/backups

## Ledger-backed local endpoint checkpoint

The opt-in `-LedgerEndpoint` drill wires the same ledger into the existing loopback-only synthetic deletion HTTP endpoint. The server checks the exact signed-in owner and current password before writing a conditional intent. The latest trusted in-memory checkpoint must match, and there must be no outstanding intent or completed entry for that owner. After durable intent/readback it revokes refresh sessions, performs the trusted hard delete, requires Auth's explicit `404/user_not_found` (not an arbitrary error), and independently verifies that projects/tasks are absent. Only a confirmed completion append returns HTTP 204. Any uncertainty after attempting intent locks this handler against additional deletions; unresolved intent blocks restoration. No automatic restart/retry/failure resolution is claimed. The prior unledgered local-only gate remains separate and is not a hosted endpoint design.

```powershell
node --test v2/tests/ledger-deletion-endpoint.node.mjs
function supabase { & npx.cmd --yes supabase@3.8.0 @args }
$env:CHROMIUM_PATH = node -p "require('@playwright/test').chromium.executablePath()"
& .\v2\integration\run-local.ps1 -LedgerEndpoint
```

This uses exact randomly generated fictional Auth accounts and records on the disposable V2 local stack. It exercises the actual browser deletion and checks that invalid input never advances the ledger, exact owner deletion yields two journal entries, completion reopens and gives the exact restore plan, no raw identity/credentials are in the journal, and stale-token/replay cannot advance it. Existing surviving-account and network-boundary checks still apply. The runner removes its temporary synthetic ledger/witness files, including on failure; failed runs may leave fictional accounts for operator review. The unit tests inject intent, revocation, deletion, readback and completion failures; no failure injection is sent to real hosted services.

The actual production endpoint, stable trusted witness/key across processes, off-host disaster durability, durable recovery of uncertain deletion, full Auth restore, retention and privacy notice remain separate approval gates. Auth error-code reference: https://supabase.com/docs/guides/auth/debugging/error-codes.

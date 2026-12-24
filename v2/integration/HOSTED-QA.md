# Hosted V2 synthetic acceptance plan (not a deployed test)

Use only the separately approved, isolated workspace backend. The private operator must verify the exact project reference, Free entitlement, current migration inventory, empty synthetic baseline, and disabled public/anonymous registration. Never reuse the legacy lead database or feed its credentials to a test. The public fictional demo stays disconnected. The local integration runner remains loopback-only; do not modify its network guard to run hosted tests.

## Canonical SQL history
The three versioned files in `v2/supabase/migrations` are the approved workspace sequence; the deletion file retains its historical local-only checkpoint comment verbatim to preserve the reviewed SQL digest. It is not standalone permission to apply SQL elsewhere. Do not generate another account-deletion migration or add V1 migrations here. Verify the migration inventory and normalized SHA-256 with the canonical schema test before any targeted change. Existing hosted versions must not be replayed. No migration repair, reset or broad grant is part of this plan.

## Proposed owner-only QA
1. Independently inspect catalog and Auth configuration; verify no unexpected records and confirm exact backend. Never expose privileged credentials. A publishable key belongs only to the approved client; privileged credentials stay in trusted process memory, never in the browser, repository or logs.
2. After **separate execution approval**, create two unique fictional confirmed Auth users through the trusted admin API (no external email delivery). Confirm account IDs and verified sign-in using a public client for each. Anonymous signup and CRUD must be denied.
3. Seed projects and assigned/unassigned tasks through each verified owner client; do not insert owner ID, timestamps or use the service role for writes. Verify readback independently, then test CRUD, duplicate IDs, constraints, exact owner-only results, malicious owner/FK attempts, cross-owner reads/updates/deletes, persistence across reauthentication, and logout.
4. Confirm privileged workspace access is SELECT-only; use exact fixture IDs in readbacks. Cleanup through the authenticated owner or trusted synthetic Auth deletion only, verifying disappearance of both accounts and their exact rows. Never delete broad ranges or reset the database; stop and report uncertainty. No live endpoint or external user account deletion.
5. After the backend gate, design a pinned hosted browser artifact and exact HTTPS callbacks; exercise actual hosted email invite/recovery, security headers, accessibility and session lifecycle separately. Custom SMTP, privacy/retention, independent durable deletion ledger, backup/restore and production deployment remain approval gates.

Regression checks here use embedded PostgreSQL and mocks. They do not create hosted users, send email, verify live session behavior, deploy an artifact, or establish production readiness.

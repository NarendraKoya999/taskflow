# TaskFlow V2 — privacy and data retention operating proposal

Status: internal design draft, 23 December 2026. Not approved, not a published privacy notice, not legal advice, not a promise of hosted retention or compliance. No real users, hosted resources or production changes authorized by this checkpoint. Existing V1 lead forms, databases and privacy wording remain separate.

## Pilot scope and minimization

Proposed initial audience: consenting adult solo freelancers tracking fictional/non-sensitive project aliases and deliverables. Invite only, no public registration; no client names, contact details, contracts, invoices, attachments, health or financial information, passwords, secrets or regulated data in task/project titles. No billing, advertising, AI processing or third-party behavioral analytics in the initial scope. Do not invite people until support, notice, provider, recovery, deletion and consent gates are approved. Market fit remains untested.

| Data category | Purpose | Proposed handling and review |
|---|---|---|
| Auth account ID, email, confirmation, password hash managed by Auth | Identify and authenticate owner; invitation and recovery | Active account lifetime; trusted deletion of account, records and refresh sessions, verified independently. Provider security/audit evidence separate. Never store plaintext passwords in app tables, logs or tracker. |
| Projects/tasks: alias, title, status, priority, due date, IDs, timestamps | Personal workspace and deliverable tracking | Keep while account is active and purpose remains valid; delete on request/pilot closure after approved process. No automatic inactive-user deletion initially. |
| Sessions, email links and temporary UI state | Permit authorized access and recover account | Existing local expiry/replay gates passed; proposed production TTL, refresh and inactivity policy need verification. Memory-only fixture UI; clear session data on logout/identity change. No tokens in logs or URL history; verify actual hosted behavior. |
| Owner JSON exports | User-controlled portability | Download is user-controlled and not recalled by server deletion. Existing local export covers projects/tasks, not a complete legal access request or provider data. |
| Support, pilot consent and feedback | Respond to questions, evidence of opt-in and product validation | Keep minimal separately; no private client data or tokens in feedback. Proposed 30-day pilot-close review, not guaranteed destruction. Decide applicable retained evidence and legal holds. |
| Operational and security logs, provider mail and request metadata | Reliability, security, incident response | Do not capture task contents, passwords, token links or credentials in application logs. Verify provider default/mandatory retention, access and legal obligations before choosing any periods. No retention claim. |
| Backups, PITR history, manual archives, clones, operator exports, test copies | Restore after loss | Proposed maximum recovery window of 30 days, subject to actual provider configuration, operational needs and legal review. No unverified or unmanaged copies. Confirm actual destruction/recoverability, not just scheduled expiry or file creation dates. |
| Pseudonymous deletion journal/witness and independently retained latest checkpoint | Prevent restored old data from reappearing | Keep at least as long as any recoverable copy could reintroduce deleted data and any applicable hold/required retention; unknown inventory or unresolved intent blocks compaction. Protect tags, keys and access. No automatic pruning or release until explicitly approved. |

Proposed pilot length: seven days for initial observation (not retention). At pilot closure offer export and verified deletion or a separately approved continuation; no public launch or continued data use by default. Dates are proposals, not enforced in code or promised to users.

## Restore and retention review contract

An approved recovery plan must list every recoverable generation, including the oldest recoverable data time across physical backups and PITR/WAL, any off-host archive, restore clone, operator export or test copy. Source timestamps must describe the underlying recoverable data provenance, not when a copy was uploaded or exported. A newer export from an older restore may contain old data; if uncertain, treat it as recoverable pre-deletion data. User-controlled downloads cannot be recalled, but must not be reimported as operator restoration material. Additional recovery sources discovered must block review until incorporated.

For a proposed ledger compaction review:
- Confirm the specific deletion, current account/record absence, latest independently witnessed checkpoint, no outstanding intent, complete inventory and no active or unknown retention hold.
- Require fresh, independently verified evidence of inventory completeness and recoverability or destruction from every source. A scheduled deletion or elapsed calendar period alone is not evidence that data is unrecoverable.
- Keep the ledger if any recoverable copy can reintroduce data from at or before deletion, regardless of age. If all conditions pass, it is a review candidate only. The authenticated append-only chain cannot be selectively edited; a future separately reviewed compaction/key rotation/epoch protocol must preserve all still-needed deletion protections.
- The offline helper `retention-review.mjs` has no provider integration, jobs, deletion, compaction or approval automation. It checks only the structure of supplied evidence. Its 24-hour freshness limit and synthetic 30-day example are proposed local test choices, not provider settings or legal determinations. True provenance, actual completeness and authority must be established by a human operational review. No source can be marked verified merely because it is inaccessible.
- Before a restore, disable access, obtain the trusted latest checkpoint, reconcile ledger against exact owner inventory, verify no pending intent and confirm Auth/permissions/data after restore. Do not reopen on inconsistency. Preserve sanitized evidence and notify the owner on suspected leakage or resurrection; do not restore over live V1 or V2.

## Approval checklist before real-user pilot

1. Confirm responsible operator/business contact and working privacy support channel; response target and escalation owner. No placeholder contact should be published.
2. Identify approved geography, intended audience, data/controller/processor roles, applicable legal requirements and age/consent approach; get appropriate review. India's DPDP Act and 2025 Rules have phased commencement; applicability and timing require current qualified review. Do not claim compliance from local tests. Review mandatory logs/retention, rights, notice, breach response and cross-border requirements.
3. Confirm actual dedicated Supabase and Netlify projects, SMTP sender/provider, off-host ledger/witness/key custody, backup/restore capability, regions, subprocessors, agreements, access, plan entitlements, cost and provider retention. Never reuse V1.
4. Verify retention inventory, actual deletion/destruction procedures, full Auth and storage restore, recovery/cutover procedures, holds, key rotation and process-failure recovery. If any provider retention is unknown, do not promise a fixed deletion period.
5. Review the separate notice draft against actual deployment behavior; approve notice, version/date, support route and opt-in record before any account invitation. Publish only after approval. Record opt-out/withdrawal and support cases without exposing account data in the master tracker.

## Official references reviewed

- India MeitY, 13 Nov 2025 commencement notification: https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf
- India MeitY, DPDP Rules 2025: https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf
- Supabase backups and PITR: https://supabase.com/docs/guides/platform/backups

The previously completed V2 local gates verify certain behaviors with fictional accounts and synthetic records; they do not establish legal compliance, provider retention, independent off-host disaster recovery, RPO/RTO or market fit.

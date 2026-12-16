# TaskFlow — Low-Level Design
Engineering candidate · December 2026

## Data model
Two independent business tables, no foreign keys.
```mermaid
erDiagram
  WAITLIST_SUBSCRIBERS {
    uuid id PK
    text email UK
    text source
    timestamptz consent_at
    timestamptz created_at
  }
  CONTACT_INQUIRIES {
    uuid id PK
    text name
    text email
    text subject
    text message
    text status
    timestamptz created_at
  }
```
UUID primary keys default gen_random_uuid(); timestamps default now() except consent_at, set server-side after explicit consent. Waitlist email required, trimmed/lowercased, unique, 3–254 chars, source defaults landing_page. Contact name 2–100, email 3–254, subject 3–150, message 10–2000 chars; all required. Status defaults new, allowed new/reviewed/resolved. Validate email format server-side. Enable RLS and revoke public/anon/authenticated table privileges; server-only insert path with explicit grants, verify actual Data API behavior before use. No returning inserted PII to clients. The five historical migrations are recorded in Supabase. See the database README before any change.

## Modules

- src/app renders the landing page, privacy notice and recovery pages. public contains the crawl files and Netlify headers.
- src/features/kanban owns the temporary board. The two form components use React Hook Form and shared Zod validation.
- src/lib/release/site.ts contains public configuration. The preview is the default. The live export needs an explicit build decision.
- src/lib/release/handler.ts dispatches exact POST paths to src/app/api. Only the Netlify wrapper can associate platform context with a request. The Next server alone still allows only the isolated local integration path.
- src/lib/security/netlify-access.ts requires production context, exact site ID and origin, two server flags, independent keys and no test overrides. It validates the platform IP and stores it only against the current Request object. The limiter gets the keyed hash.
- scripts/package-site.mjs builds an isolated static copy with no Next API directory. An approved live build also compiles a native Node function. No test fixture belongs in a deployment.

## Request flow

Check deployment context and origin, request size and JSON, schema and honeypot, client identity, then provider hostname, action and token age. Redeem the fingerprint exactly once before consuming the per-client and global quotas and inserting the lead. Duplicate waitlist emails have the same response as new signups. Never automatically retry ambiguous writes. Body, provider and database budgets are 2, 10 and 6 seconds. The browser allows another 3 seconds for network overhead and stops at 21 seconds.

## Design tokens
Primary #6366F1, accent #14B8A6, dark #0F172A, light #F8FAFC, text #1E293B, muted #64748B, success #16A34A, error #DC2626, warning #D97706. Geist Sans/Mono proposed. Verify accessible contrast before release. Breakpoints 640, 768, 1024, 1280px. Interactive Kanban demo with local tasks, move/add controls, progress; no real task persistence. Illustrative Free/Pro/Team plans at $0/$12/$24 per user/month, annual 20% discount, no payments.

## Configuration and tests

See [.env.example](../.env.example), [Operations](OPERATIONS.md) and the [acceptance matrix](ACCEPTANCE.md). Use synthetic records only in tests. Browser theme follows device preference. A production provider check and operator sign-off remain required.

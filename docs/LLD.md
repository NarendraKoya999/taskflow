# TaskFlow — Low-Level Design
Version 1.0 | Proposed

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
UUID primary keys default gen_random_uuid(); timestamps default now() except consent_at, set server-side after explicit consent. Waitlist email required, trimmed/lowercased, unique, 3–254 chars, source defaults landing_page. Contact name 2–100, email 3–254, subject 3–150, message 10–2000 chars; all required. Status defaults new, allowed new/reviewed/resolved. Validate email format server-side. Enable RLS and revoke public/anon/authenticated table privileges; server-only insert path with explicit grants, verify actual Data API behavior before use. No returning inserted PII to clients. Schema migration and permission tests pending.

## Modules
- src/app: layout, page, privacy, error, not-found, sitemap, robots, api/waitlist/route.ts, api/contact/route.ts
- src/components: ui, layout, sections, forms
- src/features: waitlist, contact
- src/lib: supabase/server.ts, validation, security, utils
- src/config, src/types, public/images, public/icons
- supabase/migrations, tests/unit, tests/integration, tests/e2e, .github/workflows/ci.yml

## Request flow
Form -> client validation -> POST -> size/input/abuse checks -> server service -> database insert -> generic JSON -> UI feedback. Normalize waitlist email and handle uniqueness atomically. Persistent rate limiter design pending; in-memory alone is insufficient on serverless.

## Design tokens
Primary #6366F1, accent #14B8A6, dark #0F172A, light #F8FAFC, text #1E293B, muted #64748B, success #16A34A, error #DC2626, warning #D97706. Geist Sans/Mono proposed. Verify accessible contrast before release. Breakpoints 640, 768, 1024, 1280px. Interactive Kanban demo with local tasks, move/add controls, progress; no real task persistence. Illustrative Free/Pro/Team plans at $0/$12/$24 per user/month, annual 20% discount, no payments.

## Configuration
SUPABASE_URL, SUPABASE_SECRET_KEY (server-only), NEXT_PUBLIC_SITE_URL. Commit empty .env.example, never actual credentials. No production database writes from CI or preview.

## Test matrix
Valid/invalid/empty email, duplicate email, missing consent, valid contact, oversized message/body, throttling, database outage, anonymous reads denied, mobile navigation, keyboard operation, production build. Test with synthetic data. Verify Supabase advisors and actual grants/RLS before deployment.

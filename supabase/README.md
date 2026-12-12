# Database foundation

The two SQL files record the exact statements already applied to the hosted TaskFlow project. Do not rerun them there. The second migration assumes the hosted automatic RLS event-trigger function public.rls_auto_enable() already exists; fresh local environments may not have it. Review that prerequisite before replaying the migration history; local replay is not yet verified.

Both lead tables have RLS enabled, no public policies, and explicit grants limiting the service_role to INSERT on these tables. The secret key is still privileged across other project resources and must stay server-only. Use insert without select/returning. Server validation, persistent rate limiting, spam controls and privacy safeguards are prerequisites to exposing public submission endpoints.

Copy .env.example to .env.local, populate credentials privately from the intended Supabase project, and never commit them. Do not use the production project for automated tests or preview writes. No API routes are enabled by this change.

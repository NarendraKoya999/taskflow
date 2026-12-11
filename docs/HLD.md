# TaskFlow — High-Level Design
Version 1.0 | Proposed

## Architecture
```mermaid
flowchart TD
  U[Visitor] -->|HTTPS| N[Next.js on Vercel]
  N --> P[React presentation]
  N --> A[Route handlers]
  A --> V[Validation and abuse controls]
  V --> S[Server-only data access]
  S --> D[(Supabase PostgreSQL)]
  G[GitHub] -->|CI and deployment| N
```

Next.js App Router, React, TypeScript, Tailwind CSS, Motion, Lucide, React Hook Form and Zod. Supabase stores leads; no separate Express service. Vitest, React Testing Library, Playwright and axe for tests. Exact versions to be verified at initialization.

## Actors and boundaries
Visitors browse and submit forms; developer maintains code; administrator reviews inquiries using authenticated Supabase Dashboard. Product demo uses temporary client state only. No public read/update/delete API.

## Security
HTTPS, server-side validation, request size limits, persistent rate limiting across serverless instances, honeypot, unique normalized email, generic duplicate response, restrictive database grants and RLS. Secret key server only; privileged credentials bypass RLS, so minimize their use and protect server routes. Do not log personal data. Preview and CI must not write production data.

## Delivery
GitHub Flow: feature branch, review PR, lint/typecheck/test/build, preview, merge, production verification. Verify Vercel plan eligibility for a freelance portfolio before public deployment. No paid resources without approval.

# TaskFlow architecture

## Published portfolio

The Netlify site is a manual static upload. Visitors can change sample tasks in browser memory. Reloading restores the sample board. Both forms are disabled. No lead records travel from this site to Supabase. The production site is independent of Git pushes. Vercel is disconnected.

## Proposed lead collection release

The public pages stay static. Only an approved live package includes a Netlify function. Native Netlify context supplies the client address, site and deployment context. Next.js route handlers implement both POST paths. No anonymous browser receives database credentials.

```mermaid
flowchart TD
  A[Visitor] --> B[Netlify static pages]
  B --> C[In-memory board]
  B --> D[Approved forms only]
  D --> E[Netlify function]
  E --> F[Turnstile verification]
  F --> G[Replay and quota checks]
  G --> H[Supabase lead tables]
```

The site owner reviews inquiries through the authenticated Supabase dashboard. No public listing, update or deletion routes exist. The privacy contact handles deletion requests after verification. Failure of identity, provider checks, database access or authorization blocks writes.

## Delivery

A pull request can build and test a static preview without production secrets. No Git push deploys the live backend. The owner selects a reviewed build, tests the target configuration and approves a separate deployment. See [Operations](OPERATIONS.md) for deployment, rollback and incident handling. The free plan is a budget constraint. Netlify usage is shared with other projects.

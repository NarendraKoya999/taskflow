# TaskFlow V2

A focused task and client-deliverable workspace for freelancers and independent developers. Built by Narendra Koya as an engineering proof of work based on the hypothesis that managing multiple client deadlines is a recurring pain point.

**[Live portfolio demo](https://taskflow-v2-by-narendra.netlify.app/)** · [Interactive workspace](https://taskflow-v2-by-narendra.netlify.app/demo/) · [Engineering case study](https://taskflow-v2-by-narendra.netlify.app/engineering/) · [Demo privacy](https://taskflow-v2-by-narendra.netlify.app/privacy/)

## What it does

- Organize work by project or client, including unassigned tasks.
- Create, edit, filter and move tasks across To do, In progress and Done.
- Focus on due-today and overdue work with priorities and deadlines.
- Explore a responsive, keyboard-accessible fictional workspace without an account.

The **public portfolio build is a static, disconnected demo**. Edits reset on exit or reload; do not enter personal or real client information. The separately tested private workspace uses Supabase Auth and PostgreSQL with owner-scoped row-level security. Public registration, hosted private workspace access and real-user onboarding are not part of this release. Product-market fit and commercial adoption have not been established.

## Engineering

| Concern | Implementation |
| --- | --- |
| Frontend | React workspace and a separate static landing/demo/engineering/privacy build |
| Auth and storage | Supabase Auth, PostgreSQL migrations, owner-scoped RLS, project/task constraints |
| Local security | Account isolation, invitation/recovery, expiry, session cleanup, export and deletion tests |
| Recovery | Isolated PostgreSQL backup/restore and deletion-reconciliation drills |
| Hosting | Existing Netlify V2 project; static production artifact without hosted functions or database connection |
| QA | Node tests, Playwright browser checks, local real Supabase gates and a separate hosted fictional-account QA exercise |

### Release evidence — 24 December 2026

- 80/80 Node tests passed in the owner's unified local QA run; later focused tests and hosted QA were checked separately.
- Two fictional hosted accounts signed in; two projects and four tasks were independently reconciled. Exact test accounts and records were cleaned up.
- Owner-run local browser tests passed; public draft and production browser smoke checks independently confirmed landing, demo status/filter/reset, engineering, privacy and unavailable sign-in.
- Owner-run HTTPS checks passed on four routes before and after publication: selected CSP, framing, nosniff, referrer policy, robots metadata/header and robots.txt.
- Published Netlify deploy: `6b2d3fb09b569d7046728a96`; reviewed source: `b6bf0a7ccae3b542c4343bd0e665754c97622b46`.
- V1, staging and hosted QA resources were preserved. No additional production account access was enabled.

These are scoped engineering results, not comprehensive security certification or evidence of real-user adoption. Hosted recovery, durable independent deletion storage, retention, operational privacy and real-user validation remain separate gates.

## Run locally

Use Node.js 24 and the repository's pinned dependencies.

```sh
npm ci
npm run dev:v2:unified
```

Open [http://127.0.0.1:3001/](http://127.0.0.1:3001/). Public demo routes require no key. Private routes require the disposable loopback stack described in [V2 engineering history](v2/README.md); never use hosted credentials in local runners.

```sh
npm run test:v2
npx playwright install chromium
node --test v2/tests/portfolio-release.browser.mjs
node --test v2/tests/portfolio-release.node.mjs v2/tests/public-demo.node.mjs
```

The browser tests require installed Playwright Chromium; set `CHROMIUM_PATH` if needed. Build a separate local portfolio review package with `node v2/portfolio-release/build.mjs`. The generated `site/` directory, not the wrapper or private workspace, is the review artifact. See [portfolio release documentation](v2/portfolio-release/README.md) for release boundaries. Commands above do not provision or deploy hosted resources.

## Repository map

| Path | Role |
| --- | --- |
| `v2/demo/`, `v2/portfolio-release/` | Isolated public demo and portfolio release |
| `v2/ui/`, `v2/auth/`, `v2/workspace/`, `v2/privacy/` | Local private workspace and safety controls |
| `v2/supabase/`, `v2/integration/`, `v2/tests/` | Schema/migrations and integration/regression gates |
| `v2/hosted-qa/`, `v2/staging/`, `v2/release-review/` | Separate fictional QA or reserved-origin review fixtures; not public real-user entrypoints |
| `src/`, `scripts/`, `supabase/`, `submission/`, `staging/` | Retained V1 implementation and operational history |
| `docs/` | Architecture, migration and acceptance evidence |

## Legacy and migration

The existing V1 implementation and database history are retained. Its previous README is available at the [pre-migration main commit](https://github.com/NarendraKoya999/taskflow/blob/c8181d7d4f6097fee1d76500397c53d59fb43da3/README.md). V1's local preview uses `npm ci` and `npm run dev` on port 3000. See the [migration checkpoint](docs/V2-MIGRATION.md), [V1 architecture](docs/HLD.md), [acceptance](docs/ACCEPTANCE.md) and [operations](docs/OPERATIONS.md). Do not mix V1/V2 migrations or delete legacy resources as part of repository consolidation.

## License

See [LICENSE](LICENSE).

# TaskFlow V2 public portfolio release

The builder generates a review artifact, not deployment authorization; retain the established landing design and interactive fictional demo. Public engineering case study and scoped demo privacy notice; no sign-in, workspace route, service key, private bundle, forms or backend connection. The candidate is intentionally noindex until separately approved.

## Review
- `node --test v2/tests/portfolio-release.node.mjs v2/tests/public-demo.node.mjs`
- `node --test v2/tests/portfolio-release.browser.mjs` (requires installed Playwright Chromium; set CHROMIUM_PATH if needed).
- `node v2/portfolio-release/build.mjs` makes a unique review package. SHA-256 covers all 11 site files. Root MANIFEST.json is outside site/. Do not deploy the parent.
- Verify local browser demo, keyboard use, responsive layout, links, reset and network separation. No live upload or root Netlify build in this step.

## Approval and release checklist
- Confirm chosen existing canonical site, plan capacity, artifact hashes and current published deploy ID; preserve V1 and databases.
- Review indexability; candidate remains noindex. Verify effective headers in a separately approved draft, not the reserved hosted-auth QA alias.
- Obtain explicit production approval specifying the existing site and artifact before publishing; no new site, paid upgrade, database mutation, main merge or resource removal.
- After approved publishing verify landing, demo, privacy, engineering and 404; verify no DB calls. If a regression occurs, preserve evidence and prepare a reviewed fix-forward static artifact; no recovery procedure has been exercised against production.
- Update recruiter/client references after canonical URL verified; describe engineering QA, not customer adoption or market fit.

## Published checkpoint — 24 December 2026

The owner separately approved the exact reviewed static artifact for the existing V2 Netlify project. [Canonical portfolio](https://taskflow-v2-by-narendra.netlify.app/) is live at deploy `6b2d3fb09b569d7046728a96` (confirmed current); reviewed source `b6bf0a7ccae3b542c4343bd0e665754c97622b46`. Owner HTTPS checks passed before and after upload and independent production browser smoke checks passed. The noindex policy is retained, private sign-in is unavailable, no database migration or hosted functions were deployed, and V1/staging/QA deploys were unchanged. The generated archive still identifies itself as a review candidate; approval was external and does not convert the builder into a general-purpose production deployment tool.

## Backend review (separate)
Hosted QA: 2 fictional users, 2 projects, 4 tasks reconciled; users, sessions, projects, tasks and storage objects returned to zero. Three migrations retained; 0 security advisor findings; 1 INFO performance finding for tasks_project_id_owner_id_fkey. Assess (project_id, owner_id) index against existing indexes/query plans in disposable PostgreSQL before proposing a migration; no schema changes applied. Actual hosted email, recovery, deletion ledger, backup retention/reconciliation, abuse controls and operational privacy are separate real-user gates. Generic sign-in error wording corrected in source only; existing QA deployment unchanged.

# TaskFlow V2 public portfolio release candidate

Review build only; retain the established landing design and interactive fictional demo. Public engineering case study and scoped demo privacy notice; no sign-in, workspace route, service key, private bundle, forms or backend connection. The candidate is intentionally noindex until separately approved.

## Review
- `node --test v2/tests/portfolio-release.node.mjs v2/tests/public-demo.node.mjs`
- `node --test v2/tests/portfolio-release.browser.mjs` (requires installed Playwright Chromium; set CHROMIUM_PATH if needed).
- `node v2/portfolio-release/build.mjs` makes a unique review package. SHA-256 covers all 11 site files. Root MANIFEST.json is outside site/. Do not deploy the parent.
- Verify local browser demo, keyboard use, responsive layout, links, reset and network separation. No live upload or root Netlify build in this step.

## Approval and rollback checklist
- Confirm chosen existing canonical site, plan capacity, artifact hashes and current published deploy ID; preserve V1 and databases.
- Review indexability; candidate remains noindex. Verify effective headers in a separately approved draft, not the reserved hosted-auth QA alias.
- Obtain explicit production approval specifying the existing site and artifact before publishing; no new site, paid upgrade, database mutation, main merge or resource removal.
- After approved publishing verify landing, demo, privacy, engineering and 404; verify no DB calls. If regression occurs, restore the recorded previous deploy through Netlify rollback after approval; rollback not exercised.
- Update recruiter/client references after canonical URL verified; describe engineering QA, not customer adoption or market fit.

## Backend review (separate)
Hosted QA: 2 fictional users, 2 projects, 4 tasks reconciled; users, sessions, projects, tasks and storage objects returned to zero. Three migrations retained; 0 security advisor findings; 1 INFO performance finding for tasks_project_id_owner_id_fkey. Assess (project_id, owner_id) index against existing indexes/query plans in disposable PostgreSQL before proposing a migration; no schema changes applied. Actual hosted email, recovery, deletion ledger, backup retention/reconciliation, abuse controls and operational privacy are separate real-user gates. Generic sign-in error wording corrected in source only; existing QA deployment unchanged.

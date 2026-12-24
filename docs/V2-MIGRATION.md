# TaskFlow unified migration — import checkpoint

## Scope and evidence (24 December 2026)

Owner approved the migration branch `migration/taskflow-unified-v2`, not replacement of `main`, deployment, provider writes, paid upgrades, or deletion. Upstream base commit `c8181d7d4f6097fee1d76500397c53d59fb43da3` and tree `ed0163155f05319b326464fab5c32ccde501af12` match the reconstructed local snapshot exactly. Imported the final working-tree V2 sources from local checkpoint `1567f9d` plus the public-demo changes; the actual upstream history is preserved as the parent of the import. The synthetic Windows account-deletion migration was generated locally; its SQL checkpoint template is retained rather than claiming a hosted migration exists.

## Single repository, separate safety boundaries

- Root package and lockfile: shared pinned dependencies; V1 commands unchanged, V2 commands exposed alongside them. No dependency upgrades.
- `src/`, `scripts/`, `supabase/`, `staging/`, `submission/`: existing V1 preview and lead-intake infrastructure retained for compatibility and later review.
- `v2/demo/`: public fictional workflow, no external calls, no authentication claims or persistent user data.
- `v2/ui/`, `auth/`, `workspace/`, `privacy/`, `integration/`: private local workspace and synthetic safety gates. Shared component code is already used by the public demo. Do not weaken the loopback restriction.
- `v2/staging/`: reserved-origin fixture only; intentionally non-deployable. Candidate validator currently refuses the existing V1 project refs; separate reviewed hosted adapter/config is required if consolidation later chooses a reusable project.
- `v2/supabase/`: disposable schema and account-deletion SQL checkpoint; do not mix with V1 migration history or run against a hosted project.

## Verified read-only infrastructure inventory

| Resource | Observed state | Proposed disposition |
| --- | --- | --- |
| Original GitHub repository | public, `main` at baseline; 16 branches | keep history and review migration branch |
| Original Netlify URL | ready | preferred eventual canonical URL |
| V2 public demo Netlify URL | ready, fictional demo | retain until safe cutover |
| Legacy staging Netlify URL | ready | evaluate dependencies before retirement |
| `taskflow` Supabase | 1 waitlist, 1 contact, 0 Auth users, no workspace tables or storage objects | preserve until classification and recovery verified |
| `taskflow-staging` Supabase | 2 waitlist, 5 contact, 0 Auth users, no workspace tables or storage objects | preserve until classification and recovery verified |

Counts are point-in-time evidence, not classification of records; never export contact contents to the public repo. Other platform dependencies and actual plan capacity remain to be verified. Do not delete or merge lead records blindly.

## Remaining migration milestones

1. Review import and compare with owner's Windows sandbox, including locally generated migration and any unshared edits.
2. Design a canonical landing/demo/workspace route structure, reconcile status/priority mappings, and retire duplicate UI only after behavioral regression. Keep fictional demo isolated from Auth and private data.
3. Review lead intake, worker, cron, storage, backup, and environment-variable dependencies; classify data before choosing a dedicated or safely repurposed backend under verified free limits. Keep migration histories intact.
4. Implement hosted environment pins, exact HTTPS callback/recovery, invite-only Auth, owner isolation, server-only deletion and independently durable deletion evidence; prove backup/recovery, privacy and operational controls. No paid upgrade without approval.
5. Test the hosted candidate with fictional accounts, then obtain explicit cutover approval. Preserve original public URL where feasible; verify links, accessibility and security on deployed artifact.
6. Remove redundant resources only after backup/reconciliation, dependency checks, and separate approval. Preserve Git history; update the portfolio and user validation tracker after the unified release.

Do not use this checkpoint as proof of product-market fit, production readiness, hosted storage, or a real-user pilot.

## Unified local frontend checkpoint (24 December 2026)

Run `npm ci` then `npm run dev:v2:unified` from the migration branch root. Open `http://127.0.0.1:3001/`. Stop any other TaskFlow loopback server on port 3001 first; do not stop the database. No key is needed for landing, `/demo`, or `/privacy`. Without a valid local public key, `/signin` and `/workspace` explicitly report that the private workspace is unavailable, rather than substitute a fake sign-in. The existing `TASKFLOW_V2_LOCAL_PUBLIC_KEY` and disposable stack procedure is required for real local sign-in. Never use a hosted key.

| Route | Behavior |
| --- | --- |
| `/` | TaskFlow landing centered on freelancer/client deliverables |
| `/demo` | Existing V2 Workspace component with fictional in-memory adapter, no password or email input, no Supabase SDK in the public bundle |
| `/signin` | Existing verified local auth flow; no public signup |
| `/workspace` | Same private entry, verified identity required; unauthenticated view becomes sign-in, signed-in view uses owner-scoped task adapter |
| `/auth/callback`, `/auth/recover` | Existing loopback-only email lifecycle; return to `/signin` in unified mode |
| `/privacy` | Accurate preview data-handling summary, not a reviewed hosted privacy policy |

The unified server is bound to loopback, checks the exact Host, serves distinct public and private assets, and gives the public routes a `connect-src 'none'` policy; all responses are no-store/noindex. Public compilation shares the same demo builder and rejects private dependencies. The public demo has no persistence, and the local private adapter guards the exact loopback API origin. These are local safety controls, not evidence of hosted isolation; paths alone are not an authorization boundary. Account deletion is not activated by the new default server.

Run `npm run test:v2` for the Node HTTP/DOM and existing workspace regression gates. The legacy V1 Next.js source, package commands and deployment configuration remain untouched. The old board implementation is not included by this unified process, but is retained on disk until V1 lead dependencies and compatibility are reviewed. Replacing V1 or publishing any local/fixture artifact is not authorized. Hosted adapter, backend selection, real Auth and privacy controls, browser re-verification and cutover remain separate milestones.


## Public portfolio production checkpoint (24 December 2026)

The earlier checkpoints above are historical descriptions of their approval scope. The owner later approved a **separate V2 static portfolio release only**, not public access to the private backend.

- Canonical website: https://taskflow-v2-by-narendra.netlify.app/
- Production deploy: `6b2d3fb09b569d7046728a96` (ready and current); draft: `6b2d3cd816db7e74afb1cb0c`; reviewed Git source: `b6bf0a7ccae3b542c4343bd0e665754c97622b46`.
- Archive SHA-256: `f3ed8c093d327237a9704f89dc362ec357ae581f5898e3431d63b230bbc56cff`; all 11 static site files matched the manifest.
- Owner Windows HTTPS pre/post tests passed on landing, demo, engineering and privacy with selected security and noindex headers and robots policy. Independent browser checks passed on production, including status, filter and exit/reset and unavailable signin. Netlify reports no functions or edge functions, and no database migrations associated with the deploy.
- Existing V1 and staging published deployment IDs, the hosted QA alias and draft alias were unchanged at verification.
- Free Legacy capacity and explicit approval were checked before the production upload. Search index restrictions were intentionally retained pending legacy consolidation; direct portfolio links work.

### Repository consolidation preflight

At the start of documentation review, `migration/taskflow-unified-v2` is 6 commits ahead and 0 behind `main` at `c8181d7d4f6097fee1d76500397c53d59fb43da3`. The Netlify V1, V2 and staging developer settings show no linked Git repository. GitHub's `ci.yml` runs checks on pull requests and main pushes, and `monitor.yml` runs a scheduled/manual public check; the inspected workflows do not publish a deploy. Cloudflare account-side Git build linkage and other external hooks have not been independently verified. Do not advance the default branch or alter integrations before reviewing those potential side effects and obtaining explicit approval. No provider, database or user changes are part of this documentation review.

Keep original Git history, source and operational evidence. Once main consolidation is separately approved, review the README and ensure that the public engineering page's source link points to the maintained branch before any future approved static redeploy. Legacy resource retirement remains a separate decision.

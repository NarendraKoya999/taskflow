# TaskFlow release acceptance

The [original requirements](SRS.md) remain the baseline. The existing static site and the new engineering candidate have different acceptance scopes.

| Requirement | Evidence in this branch | Open check |
| --- | --- | --- |
| FR-01–06 | Header, hero, board, features, use cases, pricing and FAQ. Browser suite checks navigation, task changes, annual pricing and keyboard controls. | Check the final deployment on physical devices. |
| FR-07–12 | Both forms exercised through a bundled function and disposable PostgreSQL with simulated platform, provider and REST responses. Unit coverage includes invalid input, duplicate, throttling and outages. | Verify real providers, privileges and persistence on isolated infrastructure. Public collection stays disabled. |
| FR-13 | CSS follows the system theme. | Check high contrast and device preferences on release. |
| FR-14 | Preview notice and conditional live notice, consent, deletion routine and proposed 30-day expiration. | Owner approval, monitored deletion address, retention scheduling and backup policy required. |
| FR-15 | Error boundary and custom missing-page recovery. | Recheck host-level 404 after deployment. |

## Evidence and limits

- The December 15, 2026 baseline scored 93 performance and 100 SEO, accessibility and best practices on both Lighthouse profiles. Rerun after any deployment. These are historical lab measurements.
- Check 320, 768 and 1440 CSS pixels on Chromium, Firefox and WebKit. Engine tests do not certify branded Edge or Safari. Check real Safari and Edge, keyboard order, zoom, reduced motion, screen reader announcements and Turnstile before making any WCAG claim.
- Hosted schema inspection on December 15 found all five expected migrations and row-level security on both business and three private tables. Both existing cleanup jobs reported success. No live submissions or migrations were performed.
- The embedded restore test recreates a synthetic PostgreSQL snapshot. It omits hosted trigger management, real provider access, pg_cron scheduling and Supabase infrastructure recovery. The production recovery gate remains open.
- The original goal is a marketing site with lead capture. User accounts, payments, chat and persistent task collaboration are outside scope.

## Release decision

The portfolio preview can remain public. Do not announce the lead collection MVP as complete until the operator records the checks in [Operations](OPERATIONS.md). The published Fiverr listing describes a static demonstration. Review that wording separately if collection is enabled.

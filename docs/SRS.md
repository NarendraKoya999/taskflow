# TaskFlow — Software Requirements Specification
Version 1.0 | 2026-12-11 | Proposed baseline

## Purpose
TaskFlow is an independent portfolio concept for a fictional productivity SaaS, not a commissioned client project. Small teams struggle with fragmented work and missed deadlines; early-stage SaaS businesses need a clear marketing site and a way to validate interest. The MVP delivers a responsive marketing website with genuine, secure lead capture, not a full task management service.

## Audience
Startup founders, small businesses, freelancers and remote teams.

## Business requirements
BR-01 professional online presence; BR-02 explain product value; BR-03 capture interest; BR-04 collect inquiries; BR-05 mobile and desktop support; BR-06 search discoverability; BR-07 demonstrate development skills; BR-08 target zero recurring infrastructure cost, subject to plan eligibility.

## Functional requirements
| ID | Requirement | Priority |
|---|---|---|
| FR-01 | Responsive navigation | Must |
| FR-02 | Hero and functional CTA | Must |
| FR-03 | Interactive, local-state product demo | Should |
| FR-04 | Features and use cases | Must |
| FR-05 | Illustrative monthly/yearly pricing toggle | Should |
| FR-06 | Accessible FAQ accordion | Must |
| FR-07 | Waitlist form | Must |
| FR-08 | Email validation | Must |
| FR-09 | Duplicate email prevention | Must |
| FR-10 | Contact inquiry form | Must |
| FR-11 | Loading, success and error states | Must |
| FR-12 | Persistent storage | Must |
| FR-13 | Light/dark theme | Could |
| FR-14 | Privacy notice and informed submission | Must |
| FR-15 | Error and 404 pages | Should |

Nine sections: navigation integrated with hero, product showcase, features, how it works, use cases, pricing, FAQ, waitlist/contact, footer. No fabricated testimonials, customer counts or results. Pricing and demo features are illustrative; no payment or actual SaaS enrollment.

## Non-functional requirements
Target Lighthouse performance 90+, SEO 95+, WCAG 2.2 AA (evaluate with automated and manual tests), 320px+ layouts, recent Chrome/Edge/Firefox/Safari, HTTPS, strict TypeScript, modular code, server validation, least privilege, privacy minimization, graceful failures. Scores are targets, not results.

## Out of scope
Authentication, full task management, collaboration/chat, real-time notifications, payments, admin website and mobile apps.

## Acceptance
All nine sections and navigation work; mobile/tablet/desktop layouts verified; valid waitlist/contact submissions persist; invalid and duplicate requests handled; anonymous database access denied; secrets never exposed; loading/error states; tests and build pass; accessibility/performance evaluated; public deployment and README verified. Use synthetic submissions in tests. Before public launch, clearly disclose portfolio/demo nature, actual data use, retention and contact/deletion mechanism; avoid encouraging real sensitive submissions.

## Risks
Free-tier limits and commercial-use eligibility, database inactivity, spam, privacy, scope creep and dependency vulnerabilities. Mitigate with plan review, quotas, persistent rate limiting, strict permissions, dependency lockfile, and scope control.

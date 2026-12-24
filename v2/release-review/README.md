# Unified frontend release review

This is a non-deployable, offline review checkpoint. No real site or API origin can be selected by environment variables or arguments. Existing local and demo builds are unchanged. The release review deliberately pins reserved .invalid origins and is not a production privacy policy.

## Run
- `node v2/release-review/build.mjs` creates a unique review directory under build/ and a manifest with SHA-256 for every generated file. The manifest marks it non-deployable.
- `npm run test:v2` includes package inventory and simulated browser startup boundary checks.
- `node --test v2/tests/release-review.browser.mjs` requires installed Playwright Chromium (set CHROMIUM_PATH if needed). Requests are intercepted locally; no external server is used. The review is not accessible by browsing the reserved URL normally.
- No site deployment command or root Netlify configuration is supplied.

## Target review before converting this to a hosted QA artifact
1. Confirm the owner-approved, isolated new V2 Supabase project still has the three canonical migrations, public/anonymous signup off, no real data, and the expected Free entitlement. Existing production and legacy staging are not accepted targets.
2. Choose and verify a dedicated HTTPS QA origin that does not replace a published site. A noindex header is not authentication or secrecy; QA sign-in must remain restricted to specifically provisioned fictional accounts, and Supabase owner policies remain the authorization boundary. Do not assume a proposed URL exists.
3. In a separate reviewed build, pin the exact verified origin and exact new backend and its publishable key. Do not introduce a runtime config file with user-selectable API or site origin, service keys, privileged functions or external callbacks. Keep the public landing/demo/privacy bundle disconnected. Reject mismatched origin, unknown routes, query strings and unsolicited callback fragments before authentication. Verify actual effective headers on each served route, including unknown paths and trailing-slash behavior.
4. Separately approve the QA deploy destination, plan allowance, immutable artifact/manifest and expected network origins. Test hosted UI with two exact fictional accounts and delete only those accounts/records after independent readback. A passed backend API test is not hosted browser acceptance.
5. Invitation/recovery and email delivery require exact HTTPS redirects, verified templates, actual mail and replay/expiry checks. Do not expose public signup or recovery until approved. Account deletion requires trusted server endpoint, independent durable ledger, backup reconciliation and retention review; the local endpoint is not a hosted implementation.
6. Only after release approval consider publishing the unified project at the canonical public URL, merging source, retiring redundant resources, and updating portfolio references. No paid plan or live site changes are authorized by this review.

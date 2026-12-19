# TaskFlow production verification rehearsal

This opt-in check tests the production Turnstile widget with the public Netlify hostname and a Supabase Edge Function. It cannot save leads. The normal preview build is unchanged. Keep the production forms disabled.

## Build locally with Node 24

From the repository root after npm ci:

    node verification/test.mjs
    npm run package:preview
    node verification/build.mjs --page

The test compiles the verifier and exercises mocked calls. The last command adds only security-check.html and security-check.js to the static preview. It generates build/verification/index.js separately for Supabase. Never publish the whole build directory. The public site key is safe in the browser. The private key is read only by server code. No deployment runs from these commands.

## Separate operator approval before a hosted test

1. Confirm production project kdqirzeoadjfyairdous and its other deployed functions. Supabase secrets are project-wide and available to other Edge Functions there. Obtain permission for this scope before storing the production widget secret under TASKFLOW_PRODUCTION_TURNSTILE_SECRET. Never copy staging credentials. Do not set lead submission flags.
2. Review the public endpoint and shared free quota. The browser has no Supabase login. Deploy only the generated index.js as taskflow-verify-only with JWT verification off for this function alone. No database or Netlify secrets are required. Leave TASKFLOW_VERIFY_ONLY unset initially. Expect 503 on an otherwise valid POST. The project URL and exact Origin must match. CORS cannot authenticate callers or prevent direct traffic. Apply upstream abuse controls before prolonged exposure.
3. With approval, deploy the prepared static preview only to taskflow-by-narendra.netlify.app. Verify both public forms remain disabled with node scripts/monitor.mjs. For a short supervised test set TASKFLOW_VERIFY_ONLY to enabled in production Supabase. Visit /security-check.html. Test each action with a fresh challenge. Verify HTTP 204 on success and rejection of reused tokens. Check aggregate counts before and after. Never log request bodies, tokens or keys.
4. Unset the test switch, remove the temporary endpoint, restore the original static preview, verify both forms and review usage. A successful test does not authorize live collection. Never accept a client assertion that this check passed. The eventual submission handler must verify a fresh token in the same server operation as validation, replay protection, trusted visitor rate limits and database insertion. The existing Netlify live bundle still needs scoped secrets and must not be used for this rehearsal.

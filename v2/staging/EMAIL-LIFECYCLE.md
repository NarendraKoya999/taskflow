# Undeployed staging email lifecycle fixture

The reserved-origin build now supports a fictional recovery request and explicit invitation/recovery verification. Use only intercepted browser requests and example.invalid identities. No real SMTP, project, secrets, admin endpoint, public sign-up, deployment or hosted configuration is included.

Synthetic candidate email template sketches (not installed):
- Invitation: `https://stage.taskflow-v2.invalid/auth/callback#type=invite&token_hash={{ .TokenHash }}`
- Recovery: `https://stage.taskflow-v2.invalid/auth/callback#type=recovery&token_hash={{ .TokenHash }}`

The fragment is removed before configuration or authentication requests. The user explicitly chooses Verify link, then the memory-only SDK calls verifyOtp with the exact type and token hash. A successfully verified, confirmed fictional user must match the session and independent getUser result. Password changes require that same identity and global logout. The fixture has no HTML fallback rules for hosted routing; tests intercept the exact paths. Token hashes are bearer credentials: never log, store, forward, or paste real ones into tests.

Documentation: https://supabase.com/docs/guides/auth/auth-email-templates and https://supabase.com/docs/reference/javascript/auth-verifyotp. The installed SDK accepts invite and recovery types. The fixture expects a 56-character lowercase hexadecimal SHA-224 token hash; confirm against actual GoTrue before using elsewhere. Fixture mocks cannot establish real server token purpose, expiry, replay, deliverability, throttling, session revocation or scanner behavior. A separately approved actual local GoTrue token-hash gate, and later hosted configuration and email delivery gates, are mandatory before real users. No real credentials or hosted targets should be added to this fixture.

Run `node --test v2/tests/staging.node.mjs v2/tests/staging-email.node.mjs`, then `node --test v2/tests/staging.browser.mjs v2/tests/staging-email.browser.mjs` with Chromium installed. This preserves earlier V1 and local migration gates.

## Actual local token-hash gate

From the Windows sandbox root, with the already-running disposable local stack and PowerShell CLI shim:

```powershell
function supabase { & npx.cmd --yes supabase@3.8.0 @args }
& .\v2\integration\run-local.ps1 -TokenHash
```

This uses the same lifecycle code as the staging fixture, with a separately pinned local SDK and existing local email catcher. It reconstructs the proposed fragment using the real hash from the existing GoTrue email; no email template or server settings are changed. It checks the precise token format, wrong-purpose rejection before legitimate use, real verification/identity, password changes, replay, global sign-out refresh denial and exact fictional account cleanup. If GoTrue permits an unexpected purpose or hash format, the gate stops: do not weaken the check or proceed to hosted provisioning. Prior real time-based expiry evidence is separate; this test does not change timers or prove any hosted behavior. Local email may remain in the catcher.

Format correction: Supabase Auth upstream GenerateTokenHash uses SHA-224, producing 56 lowercase hex characters, not the earlier assumed 64. This implicit-flow fixture rejects other lengths and PKCE-prefixed proofs; actual SDK verification is still required. See https://github.com/supabase/auth/blob/master/internal/crypto/crypto.go. The test now separates empty mailbox, invitation creation, capture and hash validation phases without outputting any secret.

Same-tab callback navigation: the fragment can change without a page load after a previous proof was scrubbed. On the exact reserved callback route, a new nonempty fragment triggers a full document reload, which discards old in-memory verification UI and runs the normal strict parser, scrub and explicit confirmation again. Other routes/origins are unaffected. Browser tests intentionally change the fragment in the same document and check no authentication API call occurs before user confirmation. A page reload abandons in-memory session state; server token expiry/revocation policy remains a separate review.

# TaskFlow

TaskFlow is a Next.js portfolio preview. Start at **Try the demo** to add, move, delete or reset tasks. Reloading restores the sample board. The pricing toggle is illustrative. Waitlist and contact forms are disabled in production.

## Run the preview

Use Node.js 24 and npm. No environment file, Supabase credentials or Cloudflare keys are needed. From the project root run `npm ci`, then `npm run dev`. Open http://localhost:3000.

## Verify a release locally

Run these commands from the project root with the default environment.

```sh
npm ci
npm run lint
npm run typecheck
npm run test:unit
npm run build
npm start -- -H 127.0.0.1 -p 3198
```

Keep that server open. In another terminal at the project root run the following.

```sh
npx playwright install chromium
node scripts/check-preview.mjs
```

If Chromium is already installed, set CHROMIUM_PATH to its executable instead of downloading it. The check targets loopback only. It covers navigation, board interactions, disabled forms, both API gates, privacy, 404 recovery and automated accessibility checks at 320, 768 and 1440 pixels. Manual keyboard, screen reader, cross-browser and performance checks remain separate.

## Project checkpoint

The [database acceptance record](supabase/README.md) closes M9.5.5.7.7 and records 28 local HTTP checks. Older [API notes](docs/API.md) describe intermediate stages. Preserve the existing migration history and archived database. No migration is needed to run this preview.

For a portfolio release, review the preview, confirm the hosting plan and any automatic deployments, then publish only with approval. Keep public submissions disabled.

For live lead collection, first establish a trusted client identity source on the selected host, verify real Turnstile behavior in an isolated environment, and document data use, retention and a working deletion contact. Verify both forms through the database before launch approval. The current production server rejects submissions even if the feature flag is changed. Never put local test overrides on a deployment.

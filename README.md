# TaskFlow — unified migration candidate

This branch brings the independently validated V2 workspace and fictional public demo into the existing TaskFlow repository without changing the deployed V1 release. The unified local route shell is implemented and reuses the V2 components. This is **not** a hosted full-stack release. See [Migration plan](docs/V2-MIGRATION.md) and [V2 engineering history](v2/README.md).

## V2 development commands

Use Node.js 24 and `npm ci` once at the repository root. The V1 and V2 implementations share the pinned dependencies.

| Command | Scope |
| --- | --- |
| `npm run test:v2` | Local Node regression, synthetic database/SDK fixtures |
| `npm run test:v2:browser` | Local/ intercepted browser fixtures; install Chromium first |
| `npm run build:v2:demo` | Fictional, temporary-data public demo; local output `build/v2-public-demo` |
| `npm run dev:v2:unified` | One loopback origin for landing, demo, privacy, sign-in and workspace |
| `npm run dev:v2:local` | Loopback-only workspace with separately configured disposable Supabase |
| `npm run build:v2:fixture` | **Non-deployable** staging fixture pinned to reserved `.invalid` origins |

No command above provisions or deploys a hosted resource. Never point the local runner at a hosted database. The demo has no real authentication or persistent user records. Hosted migration, release and data retirement require separate review.

## Existing V1 preview (unchanged during migration)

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

## Build and verify the release

Use Node 24 and npm ci. Install the browser engines with `npx playwright install --with-deps chromium firefox webkit`. Then run the following in order.

```sh
npm run test:database
npm run package:preview
npm run test:export
npm run test:forms
node scripts/monitor.mjs
```

Only build/release/public is the static preview. The offline form suite uses build/fixture with simulated providers. Never upload that directory. See [Acceptance](docs/ACCEPTANCE.md), [Architecture](docs/HLD.md) and [Operations](docs/OPERATIONS.md).

## Project checkpoint

The [database acceptance record](supabase/README.md) closes M9.5.5.7.7 and records 28 local HTTP checks. Older [API notes](docs/API.md) describe intermediate stages. Preserve the existing migration history and archived database. No migration is needed to run this preview.

The published portfolio is a static upload with disabled forms. This branch prepares a separate release for live collection. Follow the launch gates in Operations. The standard preview build omits functions even if the shell contains test or live flags.

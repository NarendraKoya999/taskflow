import { cpSync, readFileSync, mkdirSync, rmSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { build } from "esbuild";

const workerFixture = process.argv.includes("--worker-fixture");
const fixture = workerFixture || process.argv.includes("--fixture");
const live = fixture || process.argv.includes("--live");
const env = process.env;
const origin = "https://taskflow-by-narendra.netlify.app";
const out = workerFixture
  ? "build/worker-fixture"
  : fixture
    ? "build/fixture"
    : "build/release";
const relay = workerFixture
  ? "https://taskflow-submit.fixture.workers.dev"
  : live && !fixture
    ? env.NEXT_PUBLIC_TASKFLOW_RELAY_ORIGIN || ""
    : "";
if (
  relay &&
  !/^https:\/\/taskflow-submit\.[a-z0-9-]+\.workers\.dev$/.test(relay)
)
  throw Error("Invalid relay origin");
if (live && !fixture && relay !== "https://taskflow-submit.narendra-koya-dev.workers.dev")
  throw Error("TaskFlow requires the approved production Worker.");
if (live && !fixture && env.NEXT_PUBLIC_PRIVACY_EMAIL !== "narendra.koya.dev@gmail.com")
  throw Error("TaskFlow requires the approved privacy contact.");
if (live && !fixture && env.NEXT_PUBLIC_TURNSTILE_SITE_KEY !== "0x4AAAAAAG0B6240KOYkmanK")
  throw Error("TaskFlow requires the reviewed production public widget key.");
const work = "build/export-source";
for (const dir of [out, work]) rmSync(dir, { recursive: true, force: true });
if (
  live &&
  !fixture &&
  (env.LEAD_RELEASE_APPROVED !== "true" ||
    !/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(
      env.NEXT_PUBLIC_PRIVACY_EMAIL || "",
    ) ||
    !/^[a-zA-Z0-9_-]{10,100}$/.test(env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "") ||
    /^[123]x0{8}/.test(env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) ||
    env.NEXT_PUBLIC_SITE_URL !== origin)
)
  throw Error(
    "Live release requires approval, a production site key, canonical origin and public privacy contact.",
  );
mkdirSync(work, { recursive: true });
for (const file of ["src", "public", "package.json", "tsconfig.json"])
  cpSync(file, work + "/" + file, { recursive: true });
rmSync(work + "/src/app/api", { recursive: true });
rmSync(work + "/src/lib/release/handler.ts");
for (const file of readdirSync(work + "/src", { recursive: true }))
  if (/\.test\.tsx?$/.test(file)) rmSync(work + "/src/" + file);
cpSync("next.config.ts", work + "/next.config.ts");
const child = { ...env };
for (const k of Object.keys(child))
  if (
    /^(NEXT_PUBLIC_|SUPABASE_|TURNSTILE_|LEAD_|TASKFLOW_|RATE_LIMIT_)/.test(k)
  )
    delete child[k];
Object.assign(child, {
  NEXT_PUBLIC_TASKFLOW_RELAY_ORIGIN: relay,
  TASKFLOW_EXPORT: "1",
  NODE_ENV: "production",
  NEXT_TELEMETRY_DISABLED: "1",
  NEXT_PUBLIC_LEAD_RELEASE: live ? "live" : "preview",
  NEXT_PUBLIC_SITE_URL: origin,
  NEXT_PUBLIC_PRIVACY_EMAIL: fixture
    ? "test@example.invalid"
    : live
      ? env.NEXT_PUBLIC_PRIVACY_EMAIL
      : "",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: fixture
    ? "synthetic-test-key"
    : live
      ? env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
      : "",
});
execFileSync(
  process.execPath,
  ["../../node_modules/next/dist/bin/next", "build"],
  { cwd: work, env: child, stdio: "inherit" },
);
const html = readFileSync(work + "/out/index.html", "utf8");
if (!html.includes("TaskFlow") || html.includes("Coming soon") === live)
  throw Error("Unexpected form state");
for (const path of readdirSync(work + "/out", { recursive: true })) {
  if (!/\.(js|html|txt|json)$/.test(path)) continue;
  const data = readFileSync(work + "/out/" + path, "utf8");
  if (
    /sb_secret_|SUPABASE_SECRET_KEY|TURNSTILE_SECRET_KEY|LEAD_TEST_TOKEN/.test(
      data,
    )
  )
    throw Error("Sensitive output detected");
}
mkdirSync(out + "/functions", { recursive: true });
if (live && !relay) {
  await build({
    entryPoints: ["src/lib/release/handler.ts"],
    bundle: true,
    minifyIdentifiers: true,
    platform: "node",
    format: "esm",
    target: "node22",
    conditions: ["react-server"],
    outfile: out + "/functions/leads.mjs",
    banner: {
      js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
    },
    footer: {
      js: 'export const config = { path: ["/api/contact","/api/waitlist"] };',
    },
  });
  execFileSync(process.execPath, ["--check", out + "/functions/leads.mjs"]);
}
cpSync(work + "/out", out + "/public", { recursive: true });
rmSync(work, { recursive: true });
console.log(
  fixture
    ? "Offline test fixture only."
    : live
      ? "Live candidate built. No deployment."
      : "Static preview built. No functions or deployment.",
);

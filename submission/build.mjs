import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const staging = process.argv.includes("--staging");
const { origin, secretName } = await import(
  staging ? "./staging.mjs" : "./production.mjs"
);
const out = staging ? "build/submission-staging" : "build/submission";
const profile = {
  name: "profile",
  setup(b) {
    if (staging)
      b.onResolve({ filter: /^\.\/production\.mjs$/ }, () => ({
        path: resolve("submission/staging.mjs"),
      }));
  },
};
const sdk = "@supabase/supabase-js";
const version = JSON.parse(readFileSync("package-lock.json")).packages[
  "node_modules/" + sdk
].version;
const zodVersion = JSON.parse(readFileSync("package-lock.json")).packages["node_modules/zod"].version;
const common = {
  bundle: true,
  platform: "node",
  format: "esm",
  conditions: ["react-server"],
  target: "node22",
  minifySyntax: true,
};
await build({
  ...common,
  entryPoints: ["submission/relay.mjs"],
  plugins: [profile],
  outfile: out + "/worker/index.mjs",
});
const mapping = {
  SUPABASE_URL: "SUPABASE_URL",
  SUPABASE_SECRET_KEY: "TASKFLOW_DB_KEY",
  TURNSTILE_SECRET_KEY: secretName,
  TURNSTILE_REPLAY_HMAC_SECRET: "TURNSTILE_REPLAY_HMAC_SECRET",
  LEAD_SUBMISSIONS_ENABLED: "TASKFLOW_SUBMIT_ENABLED",
};
await build({
  ...common,
  entryPoints: ["submission/edge.mjs"],
  outfile: out + "/supabase/index.mjs",
  banner: {
    js:
      'import {Buffer} from "node:buffer";\n' +
      Object.entries(mapping)
        .map(([k, v]) => "const env_" + k + '=Deno.env.get("' + v + '");')
        .join("\n"),
  },
  define: {
    ...Object.fromEntries(
      Object.keys(mapping).map((k) => ["process.env." + k, "env_" + k]),
    ),
    "process.env.NEXT_PUBLIC_SITE_URL": JSON.stringify(origin),
    "process.env.NODE_ENV": '"production"',
    ...Object.fromEntries(
      [
        "TURNSTILE_TEST_MODE",
        "LEAD_TEST_TOKEN",
        "LEAD_INTEGRATION_TEST_MODE",
        "RATE_LIMIT_HMAC_SECRET",
      ].map((k) => ["process.env." + k, "undefined"]),
    ),
  },
  plugins: [
    profile,
    {
      name: "signed-boundary",
      setup(b) {
        if (!staging) b.onResolve({ filter: /^zod$/ }, () => ({
          path: "npm:zod@" + zodVersion, external: true,
        }));
        b.onResolve({ filter: /\/(netlify-access|client-identity)$/ }, () => ({
          path: resolve("submission/edge.mjs"),
        }));
        b.onResolve({ filter: /^\.\/test-access$/ }, () => ({
          path: "off",
          namespace: "off",
        }));
        b.onLoad({ filter: /.*/, namespace: "off" }, () => ({
          contents: "export const isolatedLeadTestAllowed=()=>false",
        }));
        b.onResolve({ filter: /^@supabase\/supabase-js$/ }, () => ({
          path: "npm:" + sdk + "@" + version,
          external: true,
        }));
      },
    },
  ],
  footer: { js: "Deno.serve(submit);" },
});

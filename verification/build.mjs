import { build } from "esbuild";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
const out = "build/verification";
mkdirSync(out, {recursive:true});
// Bundle the reviewed verifier without any Node-only or test authorization paths.
const result = await build({
  entryPoints:["verification/edge.mjs"], bundle:true, platform:"neutral",
  format:"esm", write:false, minifySyntax:true,
  define:{
    "process.env.TURNSTILE_SECRET_KEY":"productionSecret",
    "process.env.NEXT_PUBLIC_SITE_URL":JSON.stringify("https://taskflow-by-narendra.netlify.app"),
    "process.env.TURNSTILE_TEST_MODE":"undefined",
    "process.env.LEAD_SUBMISSIONS_ENABLED":"undefined",
  },
  banner:{js:'const productionSecret = Deno.env.get("TASKFLOW_PRODUCTION_TURNSTILE_SECRET");'},
  footer:{js:"Deno.serve(check);"},
  plugins:[{name:"production-only",setup(b){
    b.onResolve({filter:/^(server-only|\.\/test-access)$/}, a=>({path:a.path,namespace:"disabled"}));
    b.onLoad({filter:/.*/,namespace:"disabled"},()=>({contents:"export const isolatedLeadTestAllowed = () => false;"}));
  }}]
});
const code = result.outputFiles[0].text;
if (/process\.env|node:|service_role|sb_secret_|\/rest\/v1/.test(code)) throw Error("Unexpected dependencies");
writeFileSync(out+"/index.js",code);
if(process.argv.includes("--page")){
  const html=readFileSync("build/release/public/index.html","utf8");
  if(!html.includes("Coming soon")) throw Error("Use the static preview only");
  for(const name of ["security-check.html","security-check.js"])
    writeFileSync("build/release/public/"+name,readFileSync("verification/"+name));
}

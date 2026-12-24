import {build} from 'esbuild';
import {mkdir,writeFile,readdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const out=fileURLToPath(new URL('../../build/v2-public-demo/',import.meta.url));
export async function compilePublicDemo(){
const result=await build({entryPoints:[fileURLToPath(new URL('./main.jsx',import.meta.url))],bundle:true,write:false,outdir:out,platform:'browser',format:'esm',jsx:'automatic',minify:true,metafile:true,define:{'process.env.NODE_ENV':'"production"'}});
const forbidden=Object.keys(result.metafile.inputs).filter(p=>/node_modules\/@supabase|v2\/(auth|integration|privacy|staging|supabase)\/|v2\/ui\/(main|serve|fixture|delete-account)\./.test(p));
if(forbidden.length)throw Error('Private dependency in public bundle');
const assets={};
for(const f of result.outputFiles){const suffix=f.path.endsWith('.js')?'js':f.path.endsWith('.css')?'css':null;if(!suffix)throw Error('Unexpected output');const source=f.text;if(/sb_secret_|sb_publishable_|service_role|127\.0\.0\.1|supabase\.co/.test(source))throw Error('Unexpected credential/endpoint marker');assets['app.'+suffix]=f.contents;}
assets['index.html']='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="description" content="TaskFlow V2: interactive freelancer workflow demo using fictional, temporary data."><title>TaskFlow V2 — Interactive portfolio demo</title><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>\n';
assets['_headers']="/*\n  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-store\n";
assets['robots.txt']='User-agent: *\nDisallow: /\n';
assets['THIRD-PARTY-NOTICES.txt']=(await Promise.all(['react','react-dom','scheduler'].map(async name=>name+'\n'+await readFile(new URL('../../node_modules/'+name+'/LICENSE',import.meta.url),'utf8')))).join('\n\n');
return assets;
}
export async function writePublicDemo(){
const assets=await compilePublicDemo();
await mkdir(out,{recursive:true});
const files=Object.keys(assets).sort();if((await readdir(out)).some(p=>!files.includes(p)))throw Error('Unexpected existing output; inspect before packaging.');
for(const [name,value] of Object.entries(assets))await writeFile(join(out,name),value);
console.log('PUBLIC DEMO BUILD PASS: '+files.join(', ')+'; no private dependency, keys or API endpoint markers.');
}
if(process.argv[1]===fileURLToPath(import.meta.url))await writePublicDemo();

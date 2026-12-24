import {build} from 'esbuild';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {FIXTURE} from './config.mjs';
export const STAGING_HEADERS=Object.freeze({
 'Cache-Control':'no-store',
 'X-Content-Type-Options':'nosniff',
 'Referrer-Policy':'no-referrer',
 'X-Robots-Tag':'noindex, nofollow',
 'X-Frame-Options':'DENY',
 'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self' "+FIXTURE.apiOrigin+"; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
});
export async function compileStagingFixture(){
 const result=await build({entryPoints:[fileURLToPath(new URL('main.jsx',import.meta.url))],bundle:true,write:false,outdir:'dist',platform:'browser',format:'esm',jsx:'automatic',minify:true,metafile:true,define:{'process.env.NODE_ENV':'"production"'}});
 const js=result.outputFiles.find(f=>f.path.endsWith('.js')).contents,css=result.outputFiles.find(f=>f.path.endsWith('.css')).contents;
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>TaskFlow V2 — Undeployed staging fixture</title><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>';
 const headers='/*\n'+Object.entries(STAGING_HEADERS).map(([key,value])=>'  '+key+': '+value).join('\n')+'\n';
 const files={'index.html':html,'app.js':js,'app.css':css,'config.json':JSON.stringify(FIXTURE,null,2)+'\n','_headers':headers};
 // No SPA fallback, hosted redirects, functions, Netlify config, or secrets.
 const manifest={mode:FIXTURE.mode,deployable:false,files:Object.fromEntries(Object.entries(files).map(([name,bytes])=>[name,createHash('sha256').update(bytes).digest('hex')]))};
 return {files,manifest,inputs:Object.keys(result.metafile.inputs)};
}
export async function writeStagingFixture(){
 const base=fileURLToPath(new URL('../../build/',import.meta.url));
 await mkdir(base,{recursive:true});const dir=await mkdtemp(join(base,'taskflow-v2-staging-fixture-'));
 const {files,manifest}=await compileStagingFixture();
 for(const [name,bytes] of Object.entries({...files,'manifest.json':JSON.stringify(manifest,null,2)+'\n'}))await writeFile(join(dir,name),bytes,{flag:'wx'});
 return dir;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 if(process.argv.length!==2)throw Error('Fixture build takes no target arguments.');
 const dir=await writeStagingFixture();
 console.log('UNDEPLOYED STAGING FIXTURE BUILT: '+dir);
 console.log('Reserved .invalid origins; no real hosted configuration. Do not deploy this artifact.');
}

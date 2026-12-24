import {build} from 'esbuild';
import {buildPublicRoutes,PUBLIC_CSP} from '../unified/routes.mjs';
import {FIXTURE} from '../staging/config.mjs';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join,dirname} from 'node:path';

const common={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
export const publicHeaders=Object.freeze({...common,'Content-Security-Policy':PUBLIC_CSP});
export const privateHeaders=Object.freeze({...common,'Content-Security-Policy':PUBLIC_CSP.replace("connect-src 'none'","connect-src "+FIXTURE.apiOrigin)});
const shell='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>TaskFlow — Fictional QA review</title><link rel="stylesheet" href="/private-assets/app.css"></head><body><div id="root"></div><script type="module" src="/private-assets/app.js"></script></body></html>\n';
const notfound='<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Page unavailable | TaskFlow</title><meta name="robots" content="noindex,nofollow"><link rel="stylesheet" href="/site.css"></head><body><main><h1>Page unavailable</h1><p>This route is not enabled in the review candidate.</p><a href="/">Home</a></main></body></html>\n';
const headerBlock=(p,h)=>p+'\n'+Object.entries(h).map(([k,v])=>'  '+k+': '+v).join('\n')+'\n';
// Explicit, disjoint CSP groups. No wildcard routing or catch-all private rewrite.
export async function compileReleaseReview(){
 const routes=await buildPublicRoutes(), files={};
 const landing=String(routes.get('/')[1]).replace('Open local workspace','Open fictional QA workspace').replace('Private access is local development only.','Private access is restricted to a non-deployable fictional QA review.');
 const privacy=String(routes.get('/privacy')[1]).replace('This is a local development preview, not an operational hosted service.','This is a non-deployable fictional QA review, not an operational hosted service.').replace('Private local workspace','Fictional QA workspace').replace('The local sign-in and workspace use only the disposable loopback Supabase instance when configured. Existing confirmed fictional accounts are required; public signup is not offered. The local workspace supports owner-scoped projects and tasks. Sign out when finished.','The QA workspace accepts fictional accounts at a reserved test origin only. Public signup is not offered. No real hosted database is connected. Sign out when finished.');
 files['index.html']=landing;files['privacy/index.html']=privacy;
 for(const [url,[,value]] of routes){if(['/','/privacy','/privacy/','/demo/'].includes(url))continue;files[url==='/demo'?'demo/index.html':url.slice(1)]=value;}
 const bundle=await build({entryPoints:[fileURLToPath(new URL('./main.jsx',import.meta.url))],bundle:true,write:false,platform:'browser',format:'esm',jsx:'automatic',minify:true,outdir:'dist',metafile:true,define:{'process.env.NODE_ENV':'"production"'}});
 if(Object.keys(bundle.metafile.inputs).some(p=>/v2\/(integration|privacy|supabase)\/|v2\/ui\/(main|serve|delete-account)\./.test(p)))throw Error('Unexpected privileged/private dependency');
 for(const f of bundle.outputFiles)files['private-assets/app.'+(f.path.endsWith('.js')?'js':'css')]=f.contents;
 files['signin/index.html']=shell;files['workspace/index.html']=shell;files['404.html']=notfound;
 const publicPaths=['/','/index.html','/privacy','/privacy/','/privacy/index.html','/demo','/demo/','/demo/*','/site.css','/404.html','/robots.txt'];
 const privatePaths=['/signin','/signin/','/signin/index.html','/workspace','/workspace/','/workspace/index.html','/private-assets/*'];
 files['_headers']=publicPaths.map(p=>headerBlock(p,publicHeaders)).join('\n')+privatePaths.map(p=>headerBlock(p,privateHeaders)).join('\n');
 const manifest={mode:'fictional-release-review',deployable:false,approvedOrigin:null,files:Object.fromEntries(Object.entries(files).map(([p,v])=>[p,createHash('sha256').update(v).digest('hex')]))};
 return {files,manifest};
}
export async function writeReleaseReview(){
 const base=fileURLToPath(new URL('../../build/',import.meta.url));await mkdir(base,{recursive:true});
 const dir=await mkdtemp(join(base,'taskflow-v2-release-review-'));
 const {files,manifest}=await compileReleaseReview();
 for(const [p,v] of Object.entries({...files,'REVIEW-MANIFEST.json':JSON.stringify(manifest,null,2)+'\n'})){const dest=join(dir,p);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,v,{flag:'wx'});}
 return dir;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){if(process.argv.length!==2)throw Error('Review build does not accept hosted target arguments');console.log('NON-DEPLOYABLE RELEASE REVIEW: '+await writeReleaseReview());}

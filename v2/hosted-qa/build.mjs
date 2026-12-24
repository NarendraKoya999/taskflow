import {build} from 'esbuild';
import {compileReleaseReview} from '../release-review/build.mjs';
import {assertPin,QA_ORIGIN} from './config.mjs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,mkdtemp} from 'node:fs/promises';
import {dirname,join} from 'node:path';
export async function compileHostedQA(pin){
 assertPin(pin,QA_ORIGIN);
 const {files}=await compileReleaseReview();
 files['index.html']=String(files['index.html']).replace('non-deployable fictional QA review','hosted fictional QA draft');
 files['privacy/index.html']=String(files['privacy/index.html']).replace('non-deployable fictional QA review','hosted fictional QA draft').replace('at a reserved test origin only','at the approved draft origin only').replace('No real hosted database is connected.','Fictional workspace data is stored in the isolated QA backend; do not enter real client or personal information.');
 for(const p of ['signin/index.html','workspace/index.html'])files[p]=String(files[p]).replace('Fictional QA review','Hosted fictional QA');
 files['_headers']=String(files['_headers']).replaceAll('https://api.taskflow-v2.invalid',pin.apiOrigin);
 const output=await build({entryPoints:[fileURLToPath(new URL('./main.jsx',import.meta.url))],bundle:true,write:false,platform:'browser',format:'esm',jsx:'automatic',minify:true,outdir:'dist',metafile:true,define:{'process.env.NODE_ENV':'"production"','__TASKFLOW_QA_PIN__':JSON.stringify(pin)}});
 if(Object.keys(output.metafile.inputs).some(p=>/v2\/(integration|privacy|supabase)\/|v2\/ui\/(main|serve|delete-account)\./.test(p)))throw Error('Unexpected privileged dependency');
 for(const f of output.outputFiles)files['private-assets/app.'+(f.path.endsWith('.js')?'js':'css')]=f.contents;
 for(const [p,v] of Object.entries(files)){
  const s=String(v);if(/sb_secret_[A-Za-z0-9_-]{10,}/.test(s))throw Error('Unexpected secret key marker');
  if(!p.startsWith('private-assets/')&&p!=='_headers'&&(s.includes(pin.apiOrigin)||s.includes(pin.publicKey)))throw Error('Unexpected public page backend configuration');
 }
 return {files,manifest:{mode:'fictional-hosted-qa-draft-only',siteOrigin:QA_ORIGIN,files:Object.fromEntries(Object.entries(files).map(([p,v])=>[p,createHash('sha256').update(v).digest('hex')]))}};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 if(process.argv.length!==3||process.env.TASKFLOW_QA_BUILD_CONFIRM!=='VERIFIED_V2_DRAFT_ONLY')throw Error('Trusted operator confirmation and private pin file required; no deployment occurs here');
 const pin=JSON.parse(await readFile(process.argv[2],'utf8'));
 const {files,manifest}=await compileHostedQA(pin);
 const base=fileURLToPath(new URL('../../build/',import.meta.url));await mkdir(base,{recursive:true});const dir=await mkdtemp(join(base,'taskflow-hosted-qa-draft-'));
 for(const [name,bytes] of Object.entries(files)){const dest=join(dir,'site',name);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,bytes,{flag:'wx'});}
 await writeFile(join(dir,'MANIFEST.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
 console.log(dir);
}

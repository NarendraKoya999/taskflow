import {buildPublicRoutes,PUBLIC_CSP} from '../unified/routes.mjs';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
export async function compilePortfolioCandidate(){
 const routes=await buildPublicRoutes(),files={};
 for(const p of ['index.html','privacy/index.html','engineering/index.html','404.html'])files[p]=await readFile(new URL('./pages/'+p,import.meta.url),'utf8');
 for(const [url,[,value]] of routes)if(!['/','/privacy','/privacy/','/demo/'].includes(url))files[url==='/demo'?'demo/index.html':url.slice(1)]=value;
 files['_headers']="/*\n  Content-Security-Policy: "+PUBLIC_CSP+"\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-store\n";
 const allowed=['404.html','_headers','demo/THIRD-PARTY-NOTICES.txt','demo/app.css','demo/app.js','demo/index.html','engineering/index.html','index.html','privacy/index.html','robots.txt','site.css'];
 if(JSON.stringify(Object.keys(files).sort())!==JSON.stringify(allowed))throw Error('Unexpected release inventory');
 for(const [name,value] of Object.entries(files)){const s=String(value);if(/sb_secret_|sb_publishable_|service_role|127\.0\.0\.1|supabase\.co|\/auth\/v1\/|\/rest\/v1\//.test(s))throw Error('Unexpected private marker in '+name);if(name.endsWith('.html')&&(/href=["']\/(signin|workspace)(\/|["'])|<input[^>]+type=["']password/i.test(s)))throw Error('Unexpected private route');}
 return {files,manifest:{mode:'public-fictional-portfolio-review',productionApproved:false,files:Object.fromEntries(Object.entries(files).map(([p,v])=>[p,createHash('sha256').update(v).digest('hex')]))}};
}
export async function writePortfolioCandidate(){
 const base=fileURLToPath(new URL('../../build/',import.meta.url));await mkdir(base,{recursive:true});const dir=await mkdtemp(join(base,'taskflow-portfolio-candidate-'));
 const {files,manifest}=await compilePortfolioCandidate();
 for(const [name,value] of Object.entries(files)){const dest=join(dir,'site',name);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,value,{flag:'wx'});}
 await writeFile(join(dir,'MANIFEST.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});return dir;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){if(process.argv.length!==2)throw Error('No deploy arguments accepted');console.log('PORTFOLIO REVIEW ONLY: '+await writePortfolioCandidate());}

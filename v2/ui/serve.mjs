import {build} from 'esbuild';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {readDeletionRequest} from './delete-account.mjs';
import {validateLocalConfig,LOCAL_V2_URL} from '../auth/local-client.mjs';
export async function serve({fixture=false,port=3001,key=process.env.TASKFLOW_V2_LOCAL_PUBLIC_KEY,deletionHandler=null}={}){
 const base=fileURLToPath(new URL('.',import.meta.url));
 if(!fixture&&key)validateLocalConfig(LOCAL_V2_URL,key);
 const result=await build({entryPoints:[base+(fixture?'fixture.jsx':'main.jsx')],bundle:true,write:false,outdir:'dist',platform:'browser',format:'esm',jsx:'automatic',minify:true,define:{'process.env.NODE_ENV':'"production"'}});
 const js=result.outputFiles.find(x=>x.path.endsWith('.js')).contents,css=result.outputFiles.find(x=>x.path.endsWith('.css')).contents;
 const html=await readFile(base+'index.html');
 const server=createServer(async(req,res)=>{const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self' http://127.0.0.1:16421; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"};const host=req.headers.host;if(host!==`127.0.0.1:${server.address().port}`){res.writeHead(403,headers);return res.end();}if(req.url==='/account/delete'&&deletionHandler&&!fixture){let status=400;try{const input=await readDeletionRequest(req,`http://${host}`);if(input)status=await deletionHandler(input);}catch{}res.writeHead(status,headers);return res.end();}if(req.method!=='GET'){res.writeHead(403,headers);return res.end();}const routes={'/':['text/html; charset=utf-8',html],'/app.js':['text/javascript; charset=utf-8',js],'/app.css':['text/css; charset=utf-8',css],'/config.json':['application/json',JSON.stringify({key:fixture?null:key||null,...(!fixture&&deletionHandler?{deletionEnabled:true}:{})})]};const callback=req.url==='/auth/callback'||req.url.startsWith('/auth/callback?');const entry=callback||req.url==='/auth/recover'?routes['/']:routes[req.url];if(!entry){res.writeHead(404,headers);return res.end();}res.writeHead(200,{...headers,'Content-Type':entry[0]});res.end(entry[1]);});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});return server;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){const server=await serve();console.log(`Local workspace: http://127.0.0.1:${server.address().port}`);}

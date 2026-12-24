import {chromium} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile,stat,rm} from 'node:fs/promises';
import {join,extname,resolve,sep} from 'node:path';
import assert from 'node:assert/strict';
import {writePortfolioCandidate} from '../portfolio-release/build.mjs';
const dir=await writePortfolioCandidate();const root=resolve(dir,'site');
const server=createServer(async(req,res)=>{try{let p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(p!==root&&!p.startsWith(root+sep))throw Error('Invalid path');if((await stat(p)).isDirectory())p=join(p,'index.html');let b=await readFile(p);res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[extname(p)]||'text/plain');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");res.end(b);}catch{res.statusCode=404;res.setHeader('Content-Type','text/html');res.end(await readFile(join(root,'404.html')));}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
let browser;try{browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true});
const page=await browser.newPage();let foreign=0;await page.route('**/*',route=>{if(!route.request().url().startsWith(origin+'/')){foreign++;return route.abort();}return route.continue();});
for(const width of [1280,320]){await page.setViewportSize({width,height:900});for(const path of ['/','/engineering','/privacy']){await page.goto(origin+path);assert.equal(await page.locator('h1').count(),1);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,path+' overflow at '+width);}}
await page.goto(origin+'/demo');await page.getByRole('button',{name:'Start demo'}).click();await page.getByRole('heading',{name:'All projects'}).waitFor();await page.getByRole('button',{name:'Overdue',exact:true}).click();await page.getByRole('heading',{name:'Fix mobile navigation'}).waitFor();assert.equal(await page.getByRole('heading',{name:'Prepare website brief'}).count(),0);
await page.getByRole('button',{name:'Exit demo'}).click();await page.getByRole('button',{name:'Start demo'}).waitFor();assert.equal(foreign,0);assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
const missing=await page.goto(origin+'/signin');assert.equal(missing.status(),404);assert.equal(await page.locator('input[type=password]').count(),0);console.log('PASS local Chromium desktop/mobile landing, engineering, privacy; interactive demo filter/exit; no foreign requests or storage; sign-in 404.');
}finally{await browser?.close();await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}

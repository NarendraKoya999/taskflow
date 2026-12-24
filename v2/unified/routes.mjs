import {readFile} from 'node:fs/promises';
import {compilePublicDemo} from '../demo/build.mjs';
import {landing,privacy} from './pages.mjs';
export const PUBLIC_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
export async function buildPublicRoutes(){
 const demo=await compilePublicDemo();
 const html=demo['index.html'].replace('href="/app.css"','href="/demo/app.css"').replace('src="/app.js"','src="/demo/app.js"');
 const css=await readFile(new URL('./site.css',import.meta.url));
 return new Map([
  ['/',['text/html; charset=utf-8',landing]],
  ['/privacy',['text/html; charset=utf-8',privacy]],
  ['/privacy/',['text/html; charset=utf-8',privacy]],
  ['/site.css',['text/css; charset=utf-8',css]],
  ['/demo',['text/html; charset=utf-8',html]],
  ['/demo/',['text/html; charset=utf-8',html]],
  ['/demo/app.js',['text/javascript; charset=utf-8',demo['app.js']]],
  ['/demo/app.css',['text/css; charset=utf-8',demo['app.css']]],
  ['/demo/THIRD-PARTY-NOTICES.txt',['text/plain; charset=utf-8',demo['THIRD-PARTY-NOTICES.txt']]],
  ['/robots.txt',['text/plain; charset=utf-8',demo['robots.txt']]]
 ]);
}

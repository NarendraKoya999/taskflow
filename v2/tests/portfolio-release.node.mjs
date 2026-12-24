import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {compilePortfolioCandidate} from '../portfolio-release/build.mjs';
test('portfolio candidate isolates demo and excludes private routes; every file hashed',async()=>{
 const {files,manifest}=await compilePortfolioCandidate();
 assert.equal(manifest.productionApproved,false);
 assert.equal(Object.keys(files).length,11);
 for(const [p,v] of Object.entries(files))assert.equal(manifest.files[p],createHash('sha256').update(v).digest('hex'));
 assert.match(files['_headers'],/connect-src 'none'/);
 assert.match(files['_headers'],/X-Robots-Tag: noindex, nofollow/);
 for(const name of ['index.html','engineering/index.html','privacy/index.html','404.html']){const dom=new JSDOM(files[name]);const doc=dom.window.document;assert.equal(doc.querySelectorAll('h1').length,1);for(const link of doc.querySelectorAll('a[href]'))assert.doesNotMatch(link.getAttribute('href'),/^\/(signin|workspace)(\/|$)/);assert.equal(doc.querySelectorAll('input[type=password]').length,0);dom.window.close();}
 assert.match(files['engineering/index.html'],/market fit is not established/);
 assert.match(files['privacy/index.html'],/hosting provider may process/);
 assert.match(files['demo/index.html'],/\/demo\/app\.js/);
});

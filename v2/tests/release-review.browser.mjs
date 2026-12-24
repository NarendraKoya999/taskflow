// HTTPS fixture origins are intercepted entirely in Chromium. There is no
// DNS, real Supabase, real credentials, hosted deployment or local stack use.
import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {FIXTURE} from '../staging/config.mjs';
import {compileReleaseReview,publicHeaders,privateHeaders} from '../release-review/build.mjs';
import {randomUUID} from 'node:crypto';
const wrong='https://wrong.taskflow-v2.invalid';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
function jwt(){const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url');return enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub:owner,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})+'.synthetic';}
test('unified HTTPS review keeps demo isolated and rejects wrong origins; fictional workspace sign-in and CRUD',async()=>{
 const {files}=await compileReleaseReview();const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath()});
 try{
  const context=await browser.newContext({serviceWorkers:'block'});const foreign=[],api=[],tasks=[];
  const accessToken=jwt(),user={id:owner,email:'test@example.invalid',email_confirmed_at:'2026-12-23T00:00:00Z',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}};
  const stamp='2026-12-23T00:00:00Z';
  await context.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url());
   if([FIXTURE.siteOrigin,wrong].includes(url.origin)){
    const name=url.pathname==='/'?'index.html':url.pathname.replace(/^\//,'').replace(/\/$/,'')+(['signin','workspace','demo','privacy'].includes(url.pathname.replace(/^\//,'').replace(/\/$/,''))?'/index.html':'');
    if(!Object.hasOwn(files,name))return route.fulfill({status:404,headers:publicHeaders,body:'Not found'});
    const type=name.endsWith('.html')?'text/html':name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/plain';
    const headers=/^(signin|workspace|private-assets)\//.test(name)?privateHeaders:publicHeaders;
    return route.fulfill({status:200,headers:{...headers,'Content-Type':type},body:Buffer.from(files[name])});
   }
   if(url.origin!==FIXTURE.apiOrigin){foreign.push(url.origin);return route.abort();}
   const headers={'Access-Control-Allow-Origin':FIXTURE.siteOrigin,'Access-Control-Allow-Methods':'GET, POST, PATCH, DELETE, OPTIONS','Access-Control-Allow-Headers':request.headers()['access-control-request-headers']||'authorization, apikey, content-type, x-client-info, x-supabase-api-version, prefer, accept-profile, content-profile','Content-Type':'application/json','Access-Control-Expose-Headers':'content-range'};
   const method=request.method();
   if(method==='OPTIONS')return route.fulfill({status:204,headers});
   api.push({path:url.pathname,method,owner:url.searchParams.get('owner_id'),auth:request.headers().authorization});
   let body;
   if(url.pathname==='/auth/v1/token'&&method==='POST'){
    assert.equal(url.searchParams.get('grant_type'),'password');assert.equal(request.postDataJSON().email,user.email);
    body={access_token:accessToken,refresh_token:'synthetic-refresh-token',expires_in:3600,token_type:'bearer',user};
   }else if(url.pathname==='/auth/v1/user'&&method==='GET'){body=user;}
   else if(url.pathname==='/auth/v1/logout'&&method==='POST'){return route.fulfill({status:204,headers});}
   else if(url.pathname==='/rest/v1/projects'&&method==='GET'){assert.equal(url.searchParams.get('owner_id'),'eq.'+owner);body=[];}
   else if(url.pathname==='/rest/v1/tasks'&&method==='GET'){assert.equal(url.searchParams.get('owner_id'),'eq.'+owner);body=tasks;}
   else if(url.pathname==='/rest/v1/tasks'&&method==='POST'){
    const row=request.postDataJSON();assert.equal('owner_id' in row,false);assert.equal(row.title,'Fixture task');
    tasks.push({...row,owner_id:owner,created_at:stamp,updated_at:stamp});body=[tasks.at(-1)];
   }else{foreign.push('unexpected-api-path');return route.abort();}
   return route.fulfill({status:200,headers,body:JSON.stringify(body)});
  });
  const page=await context.newPage();
  const heading=name=>page.getByRole('heading',{name,exact:true}),button=name=>page.getByRole('button',{name,exact:true});
  await page.goto(FIXTURE.siteOrigin);await heading('Stay on top of every client deliverable.').waitFor();
  await page.getByRole('link',{name:'Try the interactive demo'}).click();await heading('Explore TaskFlow V2').waitFor();
  await button('Start demo').click();await heading('All projects').waitFor();assert.equal(api.length,0);
  await button('Exit demo').click();await heading('Explore TaskFlow V2').waitFor();
  await page.goto(FIXTURE.siteOrigin+'/privacy/');await heading('Privacy & data').waitFor();assert.equal(api.length,0);
  await page.goto(wrong+'/signin/');await heading('Release review unavailable').waitFor();assert.equal(api.length,0);
  await page.goto(FIXTURE.siteOrigin+'/signin/');await heading('Sign in to TaskFlow').waitFor();
  assert.equal(await button('Forgot password?').count(),0);
  await page.getByLabel('Email',{exact:true}).fill('real@example.com');await page.getByLabel('Password',{exact:true}).fill('fictional');await button('Sign in').click();await page.getByRole('alert').waitFor();assert.equal(api.length,0);
  await page.getByLabel('Email',{exact:true}).fill(user.email);await page.getByLabel('Password',{exact:true}).fill(randomUUID());await button('Sign in').click();await heading('All projects').waitFor();await expect(button('Create task')).toBeEnabled();
  await page.getByLabel('Task title',{exact:true}).fill('Fixture task');await button('Create task').click();await heading('Fixture task').waitFor();assert.equal(tasks.length,1);assert.equal(tasks[0].owner_id,owner);
  assert.ok(api.filter(x=>x.path.startsWith('/rest/')).every(x=>x.auth==='Bearer '+accessToken));assert.equal(await page.getByText('Delete account permanently',{exact:true}).count(),0);
  await button('Sign out').click();await heading('Sign in to TaskFlow').waitFor();assert.equal(await heading('Fixture task').count(),0);
  assert.deepEqual(foreign,[]);await page.setViewportSize({width:375,height:812});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }finally{await browser.close();}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {FIXTURE} from '../staging/config.mjs';
import {CALLBACK} from '../staging/email.mjs';
import {compileStagingFixture,STAGING_HEADERS} from '../staging/build.mjs';
const user={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',email:'a@example.invalid',email_confirmed_at:'2026-12-23T00:00:00Z',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}};
const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
const jwt=()=>enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub:user.id,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})+'.synthetic';
const invite='a'.repeat(56),recovery='b'.repeat(56);
test('staging email UI with intercepted SDK calls only: explicit verification, secret scrub, password, replay and recovery',async()=>{
 const {files}=await compileStagingFixture(),browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath()});
 try{
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:375,height:760}}),used=new Set(),calls=[],foreign=[];
  await ctx.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url()),method=req.method();
   if(url.origin===FIXTURE.siteOrigin){
    const name=['/','/auth/callback','/auth/recover'].includes(url.pathname)?'index.html':url.pathname.slice(1);
    if(!Object.hasOwn(files,name))return route.fulfill({status:404});
    return route.fulfill({status:200,headers:{...STAGING_HEADERS,'Content-Type':({'index.html':'text/html','app.js':'text/javascript','app.css':'text/css','config.json':'application/json'})[name]||'text/plain'},body:Buffer.from(files[name])});
   }
   if(url.origin!==FIXTURE.apiOrigin){foreign.push(url.origin);return route.abort();}
   const headers={'Access-Control-Allow-Origin':FIXTURE.siteOrigin,'Access-Control-Allow-Methods':'GET, POST, PUT, OPTIONS','Access-Control-Allow-Headers':req.headers()['access-control-request-headers']||'authorization, apikey, content-type, x-client-info, x-supabase-api-version','Content-Type':'application/json'};
   if(method==='OPTIONS')return route.fulfill({status:204,headers});
   calls.push([url.pathname,method]);let body,status=200;
   if(url.pathname==='/auth/v1/verify'&&method==='POST'){
    const {type,token_hash}=req.postDataJSON();
    if(used.has(token_hash)||!((type==='invite'&&token_hash===invite)||(type==='recovery'&&token_hash===recovery))){status=403;body={code:'otp_expired',msg:'Invalid or expired'};}
    else{used.add(token_hash);body={access_token:jwt(),refresh_token:'synthetic-refresh',expires_in:3600,token_type:'bearer',user};}
   }else if(url.pathname==='/auth/v1/user'&&method==='GET'){body=user;}
   else if(url.pathname==='/auth/v1/user'&&method==='PUT'){assert.equal(req.postDataJSON().password,'fictional-password-123');body=user;}
   else if(url.pathname==='/auth/v1/logout'&&method==='POST'){assert.ok(['global','local'].includes(url.searchParams.get('scope')));return route.fulfill({status:204,headers});}
   else if(url.pathname==='/auth/v1/recover'&&method==='POST'){assert.equal(req.postDataJSON().email,user.email);assert.equal(url.searchParams.get('redirect_to'),CALLBACK);body={};}
   else{foreign.push(url.pathname);return route.abort();}
   return route.fulfill({status,headers,body:JSON.stringify(body)});
  });
  const page=await ctx.newPage(),heading=name=>page.getByRole('heading',{name,exact:true}),button=name=>page.getByRole('button',{name,exact:true});
  const link=(type,hash)=>CALLBACK+'#type='+type+'&token_hash='+hash;
  // Deliberately exercise same-document navigation after the old proof was
  // scrubbed. Do not force a reload in the test; the app must do that itself.
  const openLink=async(type,hash)=>{
   const target=link(type,hash);
   if(page.url()===CALLBACK)await page.evaluate(fragment=>{location.hash=fragment;},new URL(target).hash);
   else await page.goto(target);
  };
  await page.goto(CALLBACK+'#type=invite&access_token=synthetic');await heading('Link unavailable').waitFor();assert.equal(page.url(),CALLBACK);assert.equal(calls.length,0);
  for(const [type,hash,title] of [['invite',invite,'Set your password'],['recovery',recovery,'Choose a new password']]){
   if(type==='recovery'){
    await page.goto(FIXTURE.siteOrigin);await button('Forgot password?').click();await heading('Reset your password').waitFor();await page.getByLabel('Email',{exact:true}).fill('real@example.com');await button('Send recovery link').click();await page.getByRole('alert').waitFor();assert.equal(calls.filter(c=>c[0]==='/auth/v1/recover').length,0);
    await page.getByLabel('Email',{exact:true}).fill(user.email);await button('Send recovery link').click();await expect(page.getByRole('status')).toContainText('No real email');
   }
   const before=calls.length;
   await openLink(type,hash);await heading('Confirm '+(type==='invite'?'invitation':'recovery')).waitFor();assert.equal(page.url(),CALLBACK);assert.equal(calls.length,before);
   await button('Verify link').click();await heading(title).waitFor();await page.getByLabel('New password',{exact:true}).fill('fictional-password-123');await page.getByLabel('Confirm password',{exact:true}).fill('fictional-password-123');await button('Save password').click();await heading('Password saved').waitFor();assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
   await openLink(type,hash);await button('Verify link').click();await heading('Link unavailable').waitFor();
  }
  assert.equal(calls.filter(c=>c[0]==='/auth/v1/user'&&c[1]==='PUT').length,2);assert.deepEqual(foreign,[]);
 }finally{await browser.close();}
});

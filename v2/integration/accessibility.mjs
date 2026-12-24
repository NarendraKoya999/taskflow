// Real local application with synthetic account, axe-core and keyboard/reflow checks.
// This is an automated subset of WCAG, not certification or a manual screen-reader test.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {createClient} from '@supabase/supabase-js';
import {validateRun,verifyDocker,localFetch} from './guard.mjs';
import {createDeletionHandler} from '../ui/delete-account.mjs';
import {serve} from '../ui/serve.mjs';
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:localFetch()}};
const tags=['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'];
let phase='local preflight';
const pass=s=>console.log('PASS '+s);
const ok=r=>{if(r.error)throw Error('Local API rejected request');return r.data;};
async function scan(page,label){
 const results=await new AxeBuilder({page}).withTags(tags).analyze();
 if(results.violations.length){console.error('Accessibility rule violations ('+label+'): '+results.violations.map(v=>v.id+' ['+v.impact+'] ('+v.nodes.length+' nodes)').join(', '));throw Error('Automated accessibility violations');}
 assert.ok(results.passes.length>0,'No accessibility rules executed');
 console.log('PASS axe WCAG-tagged scan: '+label+' ('+results.passes.length+' passed rules; '+results.incomplete.length+' manual-review rules)');
}
async function reflow(page,width){
 await page.setViewportSize({width,height:900});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal page overflow at '+width);
}
async function main(){
 const config=validateRun(process.env,process.argv.slice(2));verifyDocker();
 const {url,publicKey,adminKey}=config;const admin=createClient(url,adminKey,opts);
 let user,server,browser,passed=false;
 const email='taskflow-delete-'+randomUUID()+'-a@example.invalid',password=randomBytes(24).toString('base64url')+'aA1!';
 const projectName='Long project '+ 'X'.repeat(68),taskTitle='Long task '+ 'Y'.repeat(75);
 try{
  phase='synthetic user and browser';
  user=ok(await admin.auth.admin.createUser({email,password,email_confirm:true})).user;assert.ok(user?.id);
  server=await serve({port:0,key:publicKey,deletionHandler:createDeletionHandler(config)});
  const origin='http://127.0.0.1:'+server.address().port;
  const env={...process.env};delete env.TASKFLOW_V2_LOCAL_ADMIN_KEY;
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),env});
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1280,height:900}});const foreign=[];
  await context.route('**/*',route=>{const target=new URL(route.request().url());if(![origin,url].includes(target.origin)){foreign.push(target.origin);return route.abort();}return route.continue();});
  const page=await context.newPage();const button=name=>page.getByRole('button',{name,exact:true});const heading=name=>page.getByRole('heading',{name,exact:true});
  phase='login and keyboard focus';
  await page.goto(origin);await heading('Sign in to TaskFlow').waitFor();
  await scan(page,'sign-in desktop');await reflow(page,320);await scan(page,'sign-in 320px');
  await page.reload();await heading('Sign in to TaskFlow').waitFor();
  await page.keyboard.press('Tab');await expect(page.getByLabel('Email',{exact:true})).toBeFocused();
  await page.keyboard.type(email);await page.keyboard.press('Tab');await expect(page.getByLabel('Password',{exact:true})).toBeFocused();await page.keyboard.type(password);await page.keyboard.press('Enter');
  await heading('All projects').waitFor();await expect(button('Add project')).toBeEnabled();await expect(heading('All projects')).toBeFocused();
  pass('keyboard sign-in and post-navigation heading focus');
  phase='empty workspace and skip link';
  await reflow(page,1280);await scan(page,'empty workspace desktop');
  await page.getByRole('link',{name:'Skip to workspace'}).focus();await page.keyboard.press('Enter');await expect(heading('All projects')).toBeFocused();
  await page.keyboard.press('Tab');await expect(button('Refresh')).toBeFocused();
  pass('skip link and keyboard focus order');
  phase='inline validation and real CRUD';
  const projectInput=page.getByLabel('New project',{exact:true}),titleInput=page.getByLabel('Task title',{exact:true});
  await projectInput.fill('   ');await projectInput.press('Enter');await expect(page.getByRole('alert')).toHaveText('Enter a project name.');await expect(projectInput).toHaveAttribute('aria-invalid','true');await expect(projectInput).toBeFocused();
  await projectInput.fill(projectName);await projectInput.press('Enter');await button(projectName).waitFor();await expect(page.getByRole('status')).toHaveText('Project saved.');
  await titleInput.fill('   ');await button('Create task').click();await expect(page.getByRole('alert')).toHaveText('Enter a task title.');await expect(titleInput).toHaveAttribute('aria-invalid','true');await expect(titleInput).toBeFocused();
  await scan(page,'form validation');
  await titleInput.fill(taskTitle);await page.getByLabel('Project',{exact:true}).selectOption({label:projectName});await page.getByLabel('Due date',{exact:true}).fill('2000-01-01');await button('Create task').click();await heading(taskTitle).waitFor();await expect(page.getByRole('status')).toHaveText('Task saved.');
  await button(projectName).click();await expect(button(projectName)).toHaveAttribute('aria-pressed','true');await expect(button('All projects')).toHaveAttribute('aria-pressed','false');
  await button('Overdue').click();await expect(button('Overdue')).toHaveAttribute('aria-pressed','true');await heading(taskTitle).waitFor();
  await button('Edit '+taskTitle).click();await expect(titleInput).toBeFocused();await titleInput.fill(taskTitle+' edit');await button('Save task').click();await heading(taskTitle+' edit').waitFor();
  await button('Edit project '+projectName).click();await expect(page.getByLabel('Rename project',{exact:true})).toBeFocused();await page.getByLabel('Rename project',{exact:true}).fill(projectName+' edit');await button('Save project').click();await button(projectName+' edit').waitFor();
  pass('whitespace validation, announced saves, selected filters and edit focus');
  phase='responsive populated workspace and privacy controls';
  await button('All projects').click();await button('All tasks').click();
  for(const width of [1280,768,375,320]){await reflow(page,width);await scan(page,'populated workspace '+width+'px');}
  await page.getByText('Delete account permanently',{exact:true}).click();await scan(page,'expanded privacy controls 320px');
  await reflow(page,320);assert.ok(await button('Permanently delete my account').evaluate(el=>el.getBoundingClientRect().height>=44));
  pass('responsive reflow with long labels and usable destructive control');
  phase='logout and recovery routes';
  await button('Sign out').click();await heading('Sign in to TaskFlow').waitFor();await expect(heading('Sign in to TaskFlow')).toBeFocused();
  await button('Forgot password?').click();await heading('Reset your password').waitFor();await scan(page,'recovery form 320px');
  await page.goto(origin+'/auth/callback#error_code=otp_expired');await heading('Link unavailable').waitFor();await scan(page,'invalid link 320px');
  assert.deepEqual(foreign,[]);pass('logout focus, recovery and invalid-link views; local network only');passed=true;
 }finally{
  await browser?.close();if(server)await new Promise(r=>server.close(r));
  if(user){const removed=await admin.auth.admin.deleteUser(user.id,false);if(removed.error){console.error('Exact synthetic accessibility account cleanup needs review.');throw Error('Cleanup incomplete');}}
  if(!passed)console.error('Accessibility gate not passed; do not deploy.');
 }
 pass('exact synthetic account cleanup');
 console.log('REAL LOCAL ACCESSIBILITY GATE PASSED. Manual screen-reader, physical-device, user and hosted checks remain separate.');
}
main().catch(()=>{console.error('REAL LOCAL ACCESSIBILITY GATE NOT PASSED: '+phase+'.');process.exitCode=1;});

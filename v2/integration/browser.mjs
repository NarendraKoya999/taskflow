// Guarded real local browser acceptance. No hosted fallback or persistent credentials.
import assert from 'node:assert/strict';
import {randomUUID, randomBytes} from 'node:crypto';
import {chromium} from '@playwright/test';
import {createClient} from '@supabase/supabase-js';
import {validateRun, verifyDocker, localFetch} from './guard.mjs';
import {serve} from '../ui/serve.mjs';
let phase='local preflight';
const pass = label => console.log(`PASS ${label}`);
const ok = (result) => { if (result.error) throw Error('Local API rejected request'); return result.data; };
async function main(){
 const {url,publicKey,adminKey}=validateRun(process.env,process.argv.slice(2)); verifyDocker();
 const admin=createClient(url,adminKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:localFetch()}});
 let server,browser,passed=false; const users=[]; const tag=randomUUID();
 const password=randomBytes(24).toString('base64url')+'aA1!';
 try{
  phase='browser startup';
  server=await serve({fixture:false,port:0,key:publicKey});
  const origin=`http://127.0.0.1:${server.address().port}`;
  const browserEnv={...process.env}; delete browserEnv.TASKFLOW_V2_LOCAL_ADMIN_KEY;
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),env:browserEnv});
  const context=await browser.newContext({viewport:{width:1366,height:900},serviceWorkers:'block'});
  const foreign=[];const localRequests=[];
  await context.route('**/*',async route=>{const target=new URL(route.request().url());if(![origin,url].includes(target.origin)){foreign.push(target.origin);return route.abort();}return route.continue();});
  context.on('request',r=>{const target=new URL(r.url());if(![origin,url].includes(target.origin))foreign.push(target.origin);else if(target.origin===url)localRequests.push(target.pathname);});
  const page=await context.newPage();
  phase='create two fictional confirmed users';
  for(const label of ['a','b']){const email=`taskflow-browser-${tag}-${label}@example.invalid`;const {user}=ok(await admin.auth.admin.createUser({email,password,email_confirm:true}));assert.ok(user?.id);users.push({email,id:user.id});assert.ok(user.email_confirmed_at);}
  const [a,b]=users;assert.notEqual(a.id,b.id);
  const button=name=>page.getByRole('button',{name,exact:true});
  const heading=name=>page.getByRole('heading',{name,exact:true});
  const login=async account=>{await heading('Sign in to TaskFlow').waitFor();await page.getByLabel('Email',{exact:true}).fill(account.email);await page.getByLabel('Password',{exact:true}).fill(password);await button('Sign in').click();await heading('All projects').waitFor();await button('Add project').and(page.locator('button:enabled')).waitFor();};
  const logout=async()=>{await button('Sign out').click();await heading('Sign in to TaskFlow').waitFor();};
  const config=await (await localFetchForUi(origin)).json();assert.deepEqual(config,{key:publicKey});
  await page.goto(origin);phase='real browser authentication';await login(a);pass('confirmed fictional user signs in through real UI');
  phase='real browser create project and task';
  const project='Browser client '+tag.slice(0,8), title='Browser task '+tag.slice(0,8), edited='Browser revised '+tag.slice(0,8);
  await page.getByLabel('New project',{exact:true}).fill(project);await button('Add project').click();await button(project).waitFor();
  await page.getByLabel('Task title',{exact:true}).fill(title);await page.getByLabel('Project',{exact:true}).selectOption({label:project});await page.getByLabel('Due date',{exact:true}).fill('2000-01-01');await button('Create task').click();await heading(title).waitFor();
  await button('Overdue').click();await heading(title).waitFor();await page.getByLabel(`Move ${title}`,{exact:true}).selectOption('done');await heading(title).waitFor({state:'detached'});await button('All tasks').click();await heading(title).waitFor();
  await button(`Edit ${title}`).click();await page.getByLabel('Task title',{exact:true}).fill(edited);await button('Save task').click();await heading(edited).waitFor();
  // Read-only verification using the exact synthetic owner; browser never gets admin key.
  const projects=ok(await admin.from('projects').select('id,name,owner_id').eq('owner_id',a.id));
  assert.equal(projects.length,1);assert.equal(projects[0].name,project);
  const tasks=ok(await admin.from('tasks').select('id,title,project_id,status,owner_id').eq('owner_id',a.id));
  assert.equal(tasks.length,1);assert.equal(tasks[0].title,edited);assert.equal(tasks[0].status,'done');assert.equal(tasks[0].project_id,projects[0].id);pass('real browser CRUD and independent database readback');
  phase='account isolation and sign-in persistence';await logout();assert.equal(await page.getByText(edited,{exact:true}).count(),0);await login(b);assert.equal(await heading(edited).count(),0);assert.equal(await button(project).count(),0);await logout();await login(a);await heading(edited).waitFor();
  await page.reload();await heading('Sign in to TaskFlow').waitFor();await login(a);await heading(edited).waitFor();pass('account switch isolated and data survives sign-out and reload with reauthentication');
  phase='mobile layout';await page.setViewportSize({width:375,height:812});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.setViewportSize({width:1366,height:900});pass('mobile viewport has no horizontal page overflow');
  phase='exact synthetic cleanup';page.once('dialog',d=>d.accept());await button(`Delete ${edited}`).click();await heading(edited).waitFor({state:'detached'});page.once('dialog',d=>d.accept());await button(`Delete project ${project}`).click();await button(project).waitFor({state:'detached'});await logout();
  for(const user of users){for(const table of ['tasks','projects'])assert.equal(ok(await admin.from(table).select('id').eq('owner_id',user.id)).length,0);ok(await admin.auth.admin.deleteUser(user.id));}
  assert.ok(localRequests.some(p=>p.startsWith('/auth/v1/')));assert.ok(localRequests.some(p=>p.startsWith('/rest/v1/')));assert.deepEqual(foreign,[]);pass('exact synthetic account cleanup and local network boundary');passed=true;
 }finally{await browser?.close();if(server)await new Promise(r=>server.close(r));if(!passed&&users.length)console.error('Only disposable synthetic records may remain; do not reset or modify hosted data.');}
 console.log('REAL LOCAL BROWSER GATE PASSED. Invitation, recovery, privacy and hosted gates remain separate.');
}
async function localFetchForUi(origin){return fetch(origin+'/config.json',{redirect:'error',signal:AbortSignal.timeout(10000)});}
// Deliberately omit potentially sensitive Playwright/SDK diagnostics (credentials, headers).
main().catch(()=>{console.error(`REAL LOCAL BROWSER GATE NOT PASSED: ${phase}.`);process.exitCode=1;});

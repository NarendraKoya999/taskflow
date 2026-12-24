import test from 'node:test';
import assert from 'node:assert/strict';
import {consumeCallback,createEmailBrowserService,CALLBACK} from '../auth/email-browser.mjs';
const jwt=exp=>'e30.'+Buffer.from(JSON.stringify({exp})).toString('base64url')+'.test';
const fragment=(exp=2000,type='invite')=>'#'+new URLSearchParams({type,access_token:jwt(exp),refresh_token:'fake-refresh-token'});
function parse(href){const replaced=[];try{return consumeCallback({href},{replaceState:(_,__,path)=>replaced.push(path)},1000000);}finally{assert.deepEqual(replaced,['/auth/callback']);}}
test('callback scrubs fragment and rejects stale, duplicate, malformed, foreign and error callbacks',()=>{
 assert.equal(parse(CALLBACK+fragment()).type,'invite');
 assert.equal(parse(CALLBACK+fragment(2000,'recovery')).type,'recovery');
 for(const url of [CALLBACK,CALLBACK+fragment(999),CALLBACK+fragment(2000,'signup'),CALLBACK+fragment()+'&type=invite',CALLBACK+'?error=denied',CALLBACK+'#error_code=otp_expired',CALLBACK.replace('127.0.0.1','localhost')+fragment(),CALLBACK+'#type=invite&access_token=invalid&refresh_token=invalid'])assert.throws(()=>parse(url));
});
test('email client only accepts verified confirmed identity and signs out globally after password change',async()=>{
 const calls=[];const user={id:'a',email_confirmed_at:'date'};const auth={resetPasswordForEmail:async(email,opts)=>{calls.push([email,opts]);return {};},setSession:async()=>({data:{session:{user}}}),getUser:async()=>({data:{user}}),updateUser:async()=>({data:{user}}),signOut:async({scope})=>{calls.push(scope);return {};}};
 const service=createEmailBrowserService((url,key,opts)=>{assert.equal(opts.auth.persistSession,false);assert.equal(opts.auth.flowType,'implicit');assert.equal(opts.auth.detectSessionInUrl,false);return {auth};},{url:'http://127.0.0.1:16421',key:'sb_publishable_test'});
 await assert.rejects(service.request('real@example.com'));await service.request('fictional@example.invalid');assert.deepEqual(calls[0],['fictional@example.invalid',{redirectTo:CALLBACK}]);
 await assert.rejects(service.finish('fictional-long-password'));await service.accept({access_token:'fake',refresh_token:'fake'});await assert.rejects(service.finish('short'));await service.finish('fictional-long-password');assert.equal(calls.at(-1),'global');await assert.rejects(service.finish('fictional-long-password'));
 user.email_confirmed_at=null;await assert.rejects(service.accept({access_token:'fake',refresh_token:'fake'}));assert.equal(calls.at(-1),'local');
});
test('invitation and recovery components validate confirmation and show generic success/error states (simulated DOM)',async()=>{
 const {JSDOM}=await import('jsdom');const {build}=await import('esbuild');const {mkdir}=await import('node:fs/promises');const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:CALLBACK});
 for(const n of ['window','document','navigator','HTMLElement','Node','MutationObserver','FormData'])Object.defineProperty(globalThis,n,{value:n==='window'?dom.window:n==='document'?dom.window.document:dom.window[n],configurable:true,writable:true});
 await mkdir('build/v2-test',{recursive:true});await build({entryPoints:['v2/ui/EmailAccess.jsx'],outfile:'build/v2-test/EmailAccess.mjs',bundle:true,packages:'external',platform:'node',format:'esm',jsx:'automatic'});
 const {default:React}=await import('react');const {EmailAccess}=await import('../../build/v2-test/EmailAccess.mjs');const {render,screen,fireEvent,cleanup}=await import('@testing-library/react');
 const calls=[];const service={finish:async p=>calls.push(p),request:async e=>calls.push(e),cancel:async()=>{}};
 const fill=(name,value)=>fireEvent.change(screen.getByLabelText(name,{exact:true}),{target:{value}});const click=name=>fireEvent.click(screen.getByRole('button',{name,exact:true}));
 try{render(React.createElement(EmailAccess,{mode:'invite',service}));fill('New password','long-fictional-password');fill('Confirm password','different-fictional-password');click('Save password');await screen.findByRole('alert');assert.deepEqual(calls,[]);fill('Confirm password','long-fictional-password');click('Save password');await screen.findByRole('heading',{name:'Password saved'});assert.deepEqual(calls,['long-fictional-password']);cleanup();
 render(React.createElement(EmailAccess,{mode:'recover',service}));fill('Email','fictional@example.invalid');click('Send recovery link');await screen.findByRole('status');assert.equal(calls.at(-1),'fictional@example.invalid');cleanup();
 render(React.createElement(EmailAccess,{mode:'recovery',service:{...service,finish:async()=>{throw Error('sensitive detail');}}}));fill('New password','long-fictional-password');fill('Confirm password','long-fictional-password');click('Save password');const alert=await screen.findByRole('alert');assert.ok(!alert.textContent.includes('sensitive detail'));assert.equal(screen.queryByRole('button',{name:'Save password'}),null);
 }finally{cleanup();dom.window.close();}
});

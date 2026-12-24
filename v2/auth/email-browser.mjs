// Local-only callback. The fragment is untrusted; Supabase verifies the session.
import {LOCAL_V2_URL,validateLocalConfig} from './local-client.mjs';
export const CALLBACK='http://127.0.0.1:3001/auth/callback';
export function consumeCallback(location,history,now=Date.now()){
 const url=new URL(location.href);
 // Scrub credentials/errors before async work; never persist or log them.
 history.replaceState(null,'','/auth/callback');
 if(url.origin!=='http://127.0.0.1:3001'||url.pathname!=='/auth/callback'||url.search)throw Error('Invalid local callback');
 const p=new URLSearchParams(url.hash.slice(1));
 const get=name=>{if(p.getAll(name).length!==1)throw Error('Invalid local callback');return p.get(name);};
 if(p.has('error')||p.has('error_code')||p.has('error_description'))throw Error('Invalid local callback');
 const type=get('type'), access_token=get('access_token'), refresh_token=get('refresh_token');
 if(!['invite','recovery'].includes(type)||! /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(access_token)||access_token.length>8192||! /^[A-Za-z0-9_-]{8,512}$/.test(refresh_token))throw Error('Invalid local callback');
 // Unverified claims are used only to reject stale input, never authorize.
 try{const payload=JSON.parse(atob(access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));if(!Number.isFinite(payload.exp)||payload.exp*1000<=now)throw Error();}catch{throw Error('Invalid local callback');}
 return {type,access_token,refresh_token};
}
export function createEmailBrowserService(createClient,{url,key}){
 validateLocalConfig(url,key);
 const client=createClient(LOCAL_V2_URL,key,{auth:{storageKey:'taskflow-v2-local-email',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:'implicit'}});
 let owner=null;
 async function confirmed(){const {data,error}=await client.auth.getUser();if(error||!data?.user?.id||!data.user.email_confirmed_at)throw Error('Invalid local session');return data.user.id;}
 async function close(scope='local'){owner=null;const {error}=await client.auth.signOut({scope});if(error)throw Error('Session cleanup unconfirmed');}
 return {
  async request(email){if(typeof email!=='string'||! /^[^\s@]+@example\.invalid$/i.test(email.trim())||email.length>254)throw Error('Use a fictional local address');const {error}=await client.auth.resetPasswordForEmail(email.trim(),{redirectTo:CALLBACK});if(error)throw Error('Recovery request unavailable');},
  async accept({access_token,refresh_token}){try{const {data,error}=await client.auth.setSession({access_token,refresh_token});if(error||!data?.session)throw Error();owner=await confirmed();if(owner!==data.session.user.id)throw Error();}catch{try{await close();}catch{}throw Error('Invalid local session');}},
  async finish(password){if(!owner||typeof password!=='string'||password.length<12||password.length>128||await confirmed()!==owner)throw Error('Cannot change password');const {data,error}=await client.auth.updateUser({password});if(error||data?.user?.id!==owner)throw Error('Password change unconfirmed');await close('global');},
  cancel:()=>close()
 };
}

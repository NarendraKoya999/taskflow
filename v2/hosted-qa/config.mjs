// Build-time public configuration only. Project ownership and key binding must be
// verified by the trusted operator before building; regex is not authorization.
export const QA_ORIGIN='https://qa--taskflow-v2-by-narendra.netlify.app';
export function assertPin(pin,origin){
 if(!pin||Object.keys(pin).sort().join(',')!=='apiOrigin,publicKey,siteOrigin'||pin.siteOrigin!==QA_ORIGIN||origin!==QA_ORIGIN)throw Error('Unexpected QA site origin');
 const match=typeof pin.apiOrigin==='string'&&/^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(pin.apiOrigin);
 if(!match||!/^sb_publishable_[A-Za-z0-9_-]{12,256}$/.test(pin.publicKey||''))throw Error('Unexpected QA backend config');
 return pin;
}
export function qaFetch(pin,origin,fetchImpl=globalThis.fetch){
 assertPin(pin,origin);
 return (input,init={})=>{
  const url=new URL(typeof input==='string'||input instanceof URL?input:input.url);
  const method=(init.method||(input instanceof Request?input.method:'GET')).toUpperCase();
  if(url.origin!==pin.apiOrigin||url.username||url.password||url.hash)throw Error('Blocked QA destination');
  const token=url.pathname==='/auth/v1/token'&&method==='POST'&&['password','refresh_token'].includes(url.searchParams.get('grant_type'));
  const user=url.pathname==='/auth/v1/user'&&method==='GET';
  const logout=url.pathname==='/auth/v1/logout'&&method==='POST';
  const workspace=/^\/rest\/v1\/(projects|tasks)$/.test(url.pathname)&&['GET','POST','PATCH','DELETE'].includes(method);
  if(!(token||user||logout||workspace))throw Error('Blocked QA API operation');
  return fetchImpl(input,{...init,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'});
 };
}
export const isQAEmail=email=>typeof email==='string'&&/^taskflow-hosted-qa-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}-[ab]@example\.invalid$/.test(email);

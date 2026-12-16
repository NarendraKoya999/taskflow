const button=document.querySelector('#start');
const statusText=document.querySelector('#status');
const consent=document.querySelector("#consent");
consent.onchange=()=>button.disabled=!consent.checked;
button.onclick=()=>{
 if(!consent.checked)return; consent.disabled=true;
 button.disabled=true;
 statusText.textContent='Complete the Cloudflare check below.';
 const fail=()=>{statusText.textContent='Test unavailable. Refresh to try again.'};
 const s=document.createElement('script');
 s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
 s.onerror=fail;
 s.onload=()=>window.turnstile.render('#widget',{
 sitekey:'0x4AAAAAAGxQ5iQaj1UTO1v6',action:'contact_test',size:'flexible','response-field':false,
 callback:async token=>{
  statusText.textContent='Checking with the staging server…';
  try {
   const res=await fetch('/api/contact',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...Object.fromEntries(new FormData(document.querySelector('#contact'))),turnstileToken:token,consent:consent.checked}),
    credentials:'omit',redirect:'error',signal:AbortSignal.timeout(26000)
   });
   if(res.status===429){statusText.textContent='Test limit reached. Wait one minute and refresh.';return}
   if(res.status===400){statusText.textContent='Verification declined. Refresh for a new challenge.';return}
   if(res.status!==201 || (await res.json()).success!==true) return statusText.textContent='Test unavailable (HTTP '+res.status+').';
   statusText.textContent='Test inquiry accepted. No email was sent.';
  } catch (e) {statusText.textContent='Connection failed ('+e.name+'). Refresh to retry.'}
 },
 'error-callback':fail,'expired-callback':()=>{statusText.textContent='Test expired. Refresh to start again.'}
 });
 document.head.appendChild(s);
};

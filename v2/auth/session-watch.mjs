// UI-level fail-closed monitoring. The server remains authoritative; this does
// not implement a production inactivity policy or revoke an issued access JWT.
export function watchWorkspaceSession(client,owner,onLost,{
 intervalMs=15000,timeoutMs=10000,windowTarget=globalThis.window,documentTarget=globalThis.document
}={}){
 let stopped=false,checking=false,timer,deadline,subscription;
 function stop(){if(stopped)return;stopped=true;clearInterval(timer);clearTimeout(deadline);subscription?.unsubscribe();windowTarget?.removeEventListener('focus',check);documentTarget?.removeEventListener('visibilitychange',visible);}
 function lost(){if(stopped)return;stop();onLost();}
 async function check(){
  if(stopped||checking)return;checking=true;
  let timeout;
  try{
   const valid=await Promise.race([(async()=>{
    const {data,error}=await client.auth.getSession();
    const session=data?.session;
    if(error||!session?.access_token||session.user?.id!==owner)return false;
    const result=await client.auth.getUser(session.access_token);
    return !result.error&&result.data?.user?.id===owner&&Boolean(result.data.user.email_confirmed_at);
   })(),new Promise(resolve=>{deadline=timeout=setTimeout(()=>resolve(false),timeoutMs);})]);
   if(!valid)lost();
  }catch{lost();}finally{clearTimeout(timeout);checking=false;}
 }
 function visible(){if(documentTarget?.visibilityState==='visible')void check();}
 // Keep callback synchronous; never await another Auth method inside it.
 subscription=client.auth.onAuthStateChange((event,session)=>{
  if(event==='SIGNED_OUT'||(session?.user?.id&&session.user.id!==owner))queueMicrotask(lost);
 }).data.subscription;
 timer=setInterval(check,intervalMs);
 windowTarget?.addEventListener('focus',check);
 documentTarget?.addEventListener('visibilitychange',visible);
 queueMicrotask(check);
 return stop;
}

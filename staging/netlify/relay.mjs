import {isIP} from 'node:net';
const origin='https://taskflow-staging-by-narendra.netlify.app';
const server='https://trmbwyumdxbkqjpkbfsh.supabase.co/functions/v1/';
const fixture={email:'taskflow-test@example.invalid',consent:true};
const inquiry={...fixture,name:'Demo User',subject:'Product inquiry',message:'I would like to know more about TaskFlow.'};
function reply(status){
 const headers={'Cache-Control':'no-store'};
 if(status===429)headers['Retry-After']='60';
 return Response.json({success:status===200||status===201},{status,headers});
}
export function stagingHandler(kind){
 const contact=kind==='contact',fields=contact?inquiry:fixture;
 const key=contact?'turnstileToken':'token',expected=contact?201:200;
 return async(req,ctx)=>{
  if(req.url!==origin+'/api/'+kind||ctx?.deploy?.context!=='production'||!isIP(ctx?.ip)||req.headers.get('origin')!==origin)return reply(403);
  if(req.method!=='POST')return reply(405);
  if(req.headers.get('content-type')!=='application/json')return reply(415);
  if(!req.body)return reply(400);
  if(Number(req.headers.get('content-length'))>4096)return reply(413);
  const reader=req.body.getReader();
  let expired=false,token;
  const timer=setTimeout(()=>{expired=true;void reader.cancel().catch(()=>{})},2000);
  try{
   let size=0;const chunks=[];
   while(true){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>4096){void reader.cancel().catch(()=>{});return reply(413)}
    chunks.push(value);
   }
   if(expired)return reply(408);
   const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   token=data[key];
   if(typeof token!=='string'||!/^[!-~]{1,2048}$/.test(token)||
      Object.entries(fields).some(([k,v])=>data[k]!==v)||
      Object.keys(data).some(k=>!Object.hasOwn(fields,k)&&k!==key&&k!=='website')||
      (Object.hasOwn(data,'website')&&data.website!==''))return reply(400);
  }catch{return reply(400)}finally{clearTimeout(timer)}
  try{
   const res=await fetch(server+'staging-'+kind+'-test',{method:'POST',redirect:'error',
    headers:{origin,'content-type':'application/json'},signal:AbortSignal.any([req.signal,AbortSignal.timeout(20000)]),
    body:JSON.stringify({...fields,[key]:token})});
   if([400,429].includes(res.status))return reply(res.status);
   if(res.status!==expected||(await res.json()).success!==true)return reply(503);
   return reply(expected);
  }catch{return reply(503)}
 };
}

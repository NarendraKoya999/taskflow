const host = "taskflow-staging-by-narendra.netlify.app";
const origin = "https://" + host;
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
  "Cache-Control": "no-store",
  "Vary": "Origin"
};
Deno.serve(async (req: Request) => {
  const reply = (status: number) => Response.json({success:status===201,message:status===201?"Your inquiry has been submitted.":status===429?"Please wait one minute.":"Test unavailable."},
    {status,headers:status===429?{...headers,"Retry-After":"60"}:headers});
  if (req.headers.get("origin") !== origin) return reply(403);
  if (req.method === "OPTIONS") return new Response(null,{status:204,headers});
  if (req.method !== "POST") return reply(405);
  if (req.headers.get("content-type") !== "application/json") return reply(415);
  const length = Number(req.headers.get("content-length"));
  if (length > 16384) return reply(413);
  let token: string;
  try {
    if (!req.body) return reply(400);
    const reader = req.body.getReader();
    let text = "";
    const decoder = new TextDecoder();
    let size = 0;
    let expired=false;
    const timer=setTimeout(()=>{expired=true;void reader.cancel().catch(()=>{});},2000);
    try { while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 16384) {await reader.cancel(); return reply(413);}
      text += decoder.decode(value,{stream:true});
    }
    } finally {clearTimeout(timer);}
    if(expired) return reply(408);
    const data = JSON.parse(text + decoder.decode());
    if (Object.keys(data).some(k=>!["name","subject","message","turnstileToken","email","consent","website"].includes(k)) ||
        typeof data.name!=="string" || data.name.trim()!=="Demo User" ||
        typeof data.subject!=="string" || data.subject.trim()!=="Product inquiry" ||
        typeof data.message!=="string" || data.message.trim()!=="I would like to know more about TaskFlow." ||
        data.consent!==true || (data.website!==undefined && data.website!=="") ||
        typeof data.email!=="string" || data.email.trim().toLowerCase()!=="taskflow-test@example.invalid" || typeof data.turnstileToken !== "string" ||
        !/^[!-~]{1,2048}$/.test(data.turnstileToken) || data.turnstileToken === "XXXX.DUMMY.TOKEN.XXXX") return reply(400);
    token = data.turnstileToken;
  } catch {return reply(400);}
  const secret = Deno.env.get("TASKFLOW_STAGING_TURNSTILE_SECRET");
  if (!secret || /^[123]x0{8}/.test(secret)) return reply(503);
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{
      method:"POST", redirect:"error",signal:AbortSignal.timeout(10000),
      body:new URLSearchParams({secret,response:token})
    });
    if(!response.ok) return reply(503);
    const data = await response.json();
    if(data.success !== true) return reply(data["error-codes"]?.some((c:string)=>["invalid-input-response","timeout-or-duplicate"].includes(c)) ? 400 : 503);
    const age = Date.now()-Date.parse(data.challenge_ts);
    if (!(data.hostname===host && data.action==="contact_test" && age>=-5000 && age<300000)) return reply(400);
    const url="https://trmbwyumdxbkqjpkbfsh.supabase.co";
    const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if(!key || Deno.env.get("SUPABASE_URL")!==url) return reply(503);
    const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
    const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
    const db=await fetch(url+"/rest/v1/rpc/taskflow_staging_contact",{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(6000),
      headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},
      body:JSON.stringify({p_token_hash:hash})
    });
    if(!db.ok) return reply(503);
    const outcome=await db.json();
    return reply(outcome==="accepted"?201:outcome==="limited"?429:outcome==="invalid"?400:503);
  } catch { return reply(503); }
});

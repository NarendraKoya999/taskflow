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
  const reply = (status: number) => Response.json({verified:status===200},{status,headers});
  if (req.headers.get("origin") !== origin) return reply(403);
  if (req.method === "OPTIONS") return new Response(null,{status:204,headers});
  if (req.method !== "POST") return reply(405);
  if (req.headers.get("content-type") !== "application/json") return reply(415);
  const length = Number(req.headers.get("content-length"));
  if (length > 2304) return reply(413);
  let token: string;
  try {
    if (!req.body) return reply(400);
    const reader = req.body.getReader();
    let text = "";
    const decoder = new TextDecoder();
    let size = 0;
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2304) {await reader.cancel(); return reply(413);}
      text += decoder.decode(value,{stream:true});
    }
    const data = JSON.parse(text + decoder.decode());
    if (Object.keys(data).length !== 1 || typeof data.token !== "string" ||
        !/^[!-~]{1,2048}$/.test(data.token) || data.token === "XXXX.DUMMY.TOKEN.XXXX") return reply(400);
    token = data.token;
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
    return reply(data.hostname===host && data.action==="waitlist" && age>=-5000 && age<300000 ? 200 : 400);
  } catch { return reply(503); }
});

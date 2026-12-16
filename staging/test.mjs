import assert from 'node:assert/strict';
import test from 'node:test';
const origin='https://taskflow-staging-by-narendra.netlify.app';
for(const kind of ['contact','waitlist']){
  test(kind+' staging relay',async t=>{
    const {default:handle,config}=await import('./netlify/functions/'+kind+'.mjs');
    const contact=kind==='contact';
    const ok=contact?201:200;
    assert.deepEqual(config,{path:'/api/'+kind,rateLimit:{windowLimit:contact?2:3,windowSize:60,aggregateBy:['ip','domain']}});
    const fields={email:'taskflow-test@example.invalid',consent:true,...(contact?
      {name:'Demo User',subject:'Product inquiry',message:'I would like to know more about TaskFlow.',turnstileToken:'fixture'}:
      {token:'fixture'})};
    const context={ip:'192.0.2.1',deploy:{context:'production'}};
    const request=async (expected,body=fields,ctx=context,site=origin)=>{
      const res=await handle(new Request(site+config.path,{method:'POST',headers:{origin:site,'content-type':'application/json'},body:JSON.stringify(body)}),ctx);
      assert.equal(res.status,expected);
      assert.equal(res.headers.get('cache-control'),'no-store');
      if(expected===429) assert.equal(res.headers.get('retry-after'),'60');
      assert.deepEqual(await res.json(),{success:expected===ok});
    };
    const outbound=t.mock.method(globalThis,'fetch',async()=>{throw Error('Offline')});
    await request(403,fields,{...context,ip:''});
    await request(403,fields,{...context,deploy:{context:'deploy-preview'}});
    await request(403,fields,context,'https://taskflow-by-narendra.netlify.app');
    for(const change of [{consent:false},{email:'other@example.invalid'},{website:'spam'},{unexpected:true}]){
      await request(400,{...fields,...change});
    }
    await request(413,{extra:'x'.repeat(5000)});
    assert.equal(outbound.mock.callCount(),0);
    await request(503);
    for(const status of [400,429,503,ok]){
      outbound.mock.mockImplementation(async()=>Response.json({success:status===ok},{status}));
      await request(status);
      const [url,options]=outbound.mock.calls.at(-1).arguments;
      assert.equal(url,'https://trmbwyumdxbkqjpkbfsh.supabase.co/functions/v1/staging-'+kind+'-test');
      assert.deepEqual(JSON.parse(options.body),fields);
      assert.deepEqual(options.headers,{origin,'content-type':'application/json'});
    }
    assert.equal(outbound.mock.callCount(),5);
  });
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {JWT_SECONDS,OTP_SECONDS,jwtExpiry,verifyExpiryDocker} from '../integration/expiry-guard.mjs';
import {PROJECT} from '../integration/guard.mjs';
const runner=(otp=OTP_SECONDS,jwt=JWT_SECONDS)=>args=>{
 if(args[0]==='context')return 'npipe:////./pipe/docker_engine';
 const format=args[2],container=args[3];
 if(format.includes('State.Running'))return 'true';
 if(format.includes('NetworkSettings.Ports'))return JSON.stringify({'8000/tcp':[{HostIp:'127.0.0.1',HostPort:container.includes('inbucket')?'16424':'16421'}]});
 if(format.includes('Config.Env'))return [`GOTRUE_SMTP_HOST=supabase_inbucket_${PROJECT}`,'GOTRUE_SMTP_PORT=1025','GOTRUE_DISABLE_SIGNUP=true','GOTRUE_SITE_URL=http://127.0.0.1:3001',`GOTRUE_MAILER_OTP_EXP=${otp}`,`GOTRUE_JWT_EXP=${jwt}`].join('\n');
 throw Error('unexpected command');
};
test('expiry preflight requires genuine isolated runtime short TTLs',()=>{verifyExpiryDocker(runner());assert.throws(()=>verifyExpiryDocker(runner(3600)));assert.throws(()=>verifyExpiryDocker(runner(90,3600)));});
test('issued token expiry parser rejects implausible or already stale time bounds',()=>{const now=1700000000000;const token=seconds=>({access_token:'e30.'+Buffer.from(JSON.stringify({exp:now/1000+seconds})).toString('base64url')+'.fixture'});assert.equal(jwtExpiry(token(180),now),now+180000);for(const seconds of [-1,0,59,191,3600])assert.throws(()=>jwtExpiry(token(seconds),now));assert.throws(()=>jwtExpiry({access_token:'bad'},now));});

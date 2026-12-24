import {execFileSync} from 'node:child_process';
import {PROJECT} from './guard.mjs';
import {verifyMailDocker} from './mail-guard.mjs';
export const OTP_SECONDS=90;
export const JWT_SECONDS=180;
export function verifyExpiryDocker(run=(args)=>execFileSync('docker',args,{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:10000}).trim()){
 verifyMailDocker(run);
 const env=run(['inspect','--format','{{range .Config.Env}}{{println .}}{{end}}',`supabase_auth_${PROJECT}`]).split(/\r?\n/);
 if(!env.includes('GOTRUE_MAILER_OTP_EXP='+OTP_SECONDS)||!env.includes('GOTRUE_JWT_EXP='+JWT_SECONDS))throw Error('Expected shortened disposable Auth expiry settings not running');
}
export function jwtExpiry(session,now=Date.now()){
 const exp=JSON.parse(Buffer.from(session.access_token.split('.')[1],'base64url').toString('utf8')).exp;
 const remaining=exp*1000-now;
 if(!Number.isFinite(exp)||remaining<60000||remaining>(JWT_SECONDS+10)*1000)throw Error('Unexpected test JWT expiry');
 return exp*1000;
}

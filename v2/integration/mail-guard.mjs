import {execFileSync} from 'node:child_process';
import {PROJECT,verifyDocker} from './guard.mjs';
import {LOCAL_V2_URL} from '../auth/local-client.mjs';
export const MAIL_ORIGIN='http://127.0.0.1:16424';
export const CALLBACK='http://127.0.0.1:3001/auth/callback';
const container=`supabase_inbucket_${PROJECT}`;
export function verifyMailDocker(run=(args)=>execFileSync('docker',args,{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:10000}).trim()){
 verifyDocker(run);
 const env=run(['inspect','--format','{{range .Config.Env}}{{println .}}{{end}}',`supabase_auth_${PROJECT}`]).split(/\r?\n/);
 for(const expected of [`GOTRUE_SMTP_HOST=${container}`,'GOTRUE_SMTP_PORT=1025','GOTRUE_DISABLE_SIGNUP=true','GOTRUE_SITE_URL=http://127.0.0.1:3001'])if(!env.includes(expected))throw Error('Unexpected disposable SMTP configuration');
 if(run(['inspect','--format','{{.State.Running}}',container])!=='true')throw Error('Local mail catcher not running');
 const ports=JSON.parse(run(['inspect','--format','{{json .NetworkSettings.Ports}}',container]));
 if(!Object.values(ports||{}).flat().some(p=>p?.HostPort==='16424'&&p.HostIp==='127.0.0.1'))throw Error('Expected loopback mail port not published');
}
function syntheticAddress(mailbox){if(!/^taskflow-mail-[a-f0-9-]{36}$/.test(mailbox))throw Error('Unexpected synthetic mailbox');return mailbox+'@example.invalid';}
export function mailSearchPath(mailbox){return '/api/v1/search?query='+encodeURIComponent('to:'+syntheticAddress(mailbox));}
export function mailMessagePath(id){if(typeof id!=='string'||! /^[A-Za-z0-9_-]{1,120}$/.test(id)||id.toLowerCase()==='latest')throw Error('Unexpected message ID');return '/api/v1/message/'+encodeURIComponent(id);}
export function exactRecipient(message,mailbox){const address=syntheticAddress(mailbox);return Array.isArray(message?.To)&&message.To.length===1&&message.To[0]?.Address===address;}
export function recipientMessages(result,mailbox){if(!Array.isArray(result?.messages))throw Error('Unexpected Mailpit search response');return result.messages.filter(row=>exactRecipient(row,mailbox));}
export function tokenFromMessage(message,type){
 if(!['invite','recovery'].includes(type))throw Error('Unexpected token type');
 const html=typeof message?.HTML==='string'?message.HTML:'';const plain=typeof message?.Text==='string'?message.Text:'';
 const candidates=[...html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map(m=>m[1]);candidates.push(...(plain.match(/https?:\/\/[^\s<>"']+/g)||[]));
 const tokens=new Set();for(const candidate of candidates){let link;try{link=new URL(candidate.replace(/&amp;|&#38;/g,'&'));}catch{continue;}
 if(link.origin!==LOCAL_V2_URL||link.pathname!=='/auth/v1/verify'||link.username||link.password||link.hash)continue;
 const q=link.searchParams;if(q.getAll('type').length!==1||q.get('type')!==type||q.getAll('token').length!==1||q.getAll('redirect_to').length!==1||q.get('redirect_to')!==CALLBACK)continue;
 const token=q.get('token');if(/^[A-Za-z0-9_-]{16,256}$/.test(token))tokens.add(token);
 }
 if(tokens.size!==1)throw Error('Expected exactly one verified local email link');return [...tokens][0];
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyMailDocker, mailSearchPath, mailMessagePath, exactRecipient, recipientMessages, tokenFromMessage, CALLBACK} from '../integration/mail-guard.mjs';
import {PROJECT} from '../integration/guard.mjs';
const recipient='taskflow-mail-12345678-1234-1234-1234-123456789abc';
const token='fictional-test-hash-1234567890';
const link=(type='invite',url='http://127.0.0.1:16421',hash=token)=>`${url}/auth/v1/verify?token=${hash}&type=${type}&redirect_to=${encodeURIComponent(CALLBACK)}`;
const msg=url=>({HTML:`<a href="${url.replaceAll('&','&amp;')}">Continue</a>`});
test('mail parser accepts only expected local invitation/recovery token and callback',()=>{
 assert.equal(tokenFromMessage(msg(link()),'invite'),token);assert.equal(tokenFromMessage(msg(link('recovery')),'recovery'),token);
 assert.throws(()=>tokenFromMessage(msg(link('invite','https://example.invalid')),'invite'));assert.throws(()=>tokenFromMessage(msg(link()),'recovery'));assert.throws(()=>tokenFromMessage(msg(link()+'&token=duplicate'),'invite'));assert.throws(()=>tokenFromMessage(msg(link().replace(encodeURIComponent(CALLBACK),'https://example.invalid')),'invite'));
 assert.throws(()=>tokenFromMessage({HTML:msg(link()).HTML+msg(link('invite',undefined,'different-test-hash-123456789')).HTML},'invite'));
});
test('Mailpit API paths reject unrelated mailboxes, latest alias and path traversal',()=>{
 assert.equal(mailSearchPath(recipient),'/api/v1/search?query='+encodeURIComponent('to:'+recipient+'@example.invalid'));
 assert.equal(mailMessagePath('2FBBJL7M7OKnpVWZgh2ped'),'/api/v1/message/2FBBJL7M7OKnpVWZgh2ped');
 assert.throws(()=>mailSearchPath('someone'));assert.throws(()=>mailMessagePath('../other'));assert.throws(()=>mailMessagePath('latest'));
});
test('Mailpit exact-recipient filter rejects other or multiple recipients and malformed API response',()=>{
 const own={ID:'one',To:[{Address:recipient+'@example.invalid'}]};const other={ID:'two',To:[{Address:'another@example.invalid'}]};
 assert.ok(exactRecipient(own,recipient));assert.ok(!exactRecipient(other,recipient));assert.ok(!exactRecipient({To:[...own.To,...other.To]},recipient));
 assert.deepEqual(recipientMessages({messages:[own,other]},recipient),[own]);assert.deepEqual(recipientMessages({messages:[]},recipient),[]);
 assert.throws(()=>recipientMessages(null,recipient));assert.throws(()=>recipientMessages([],recipient));
 assert.equal(tokenFromMessage({Text:link()},'invite'),token);
});
test('mail guard rejects external delivery or non-loopback mailbox binding',()=>{
 const fixture=(host=`supabase_inbucket_${PROJECT}`,ip='127.0.0.1')=>args=>{if(args[0]==='context')return 'npipe:////./pipe/docker_engine';if(args[2]==='{{.State.Running}}')return 'true';if(args[2]==='{{json .NetworkSettings.Ports}}')return JSON.stringify({'8000/tcp':[{HostPort:args[3].includes('inbucket')?'16424':'16421',HostIp:args[3].includes('inbucket')?ip:'127.0.0.1'}]});if(args[2].includes('.Config.Env'))return [`GOTRUE_SMTP_HOST=${host}`,'GOTRUE_SMTP_PORT=1025','GOTRUE_DISABLE_SIGNUP=true','GOTRUE_SITE_URL=http://127.0.0.1:3001'].join('\n');throw Error('Unexpected Docker command');};
 verifyMailDocker(fixture());assert.throws(()=>verifyMailDocker(fixture('smtp.example.invalid')));assert.throws(()=>verifyMailDocker(fixture(undefined,'0.0.0.0')));
});

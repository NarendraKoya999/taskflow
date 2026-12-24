import test from 'node:test';
import assert from 'node:assert/strict';
import {withLocalFixtureOwner,seedOwnedWorkspace,removeOwnedWorkspace} from '../integration/fixture-owner.mjs';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const user={id:A,email:'taskflow-export-12345678-1234-1234-1234-123456789abc-a@example.invalid'};
const input={url:'http://127.0.0.1:16421',publicKey:'sb_publishable_fixture',user,password:'fictional'};
test('fixture owner validates identity, performs work and clears only its session',async()=>{
 const calls=[];const confirmed={...user,email_confirmed_at:'yes'};
 const sdk=(_url,key)=>{assert.equal(key,input.publicKey);return {auth:{
 signInWithPassword:async()=>({data:{user:confirmed,session:{user:confirmed}}}),
 getUser:async()=>({data:{user:confirmed}}),
 signOut:async opts=>{calls.push(opts);return {}}}};};
 assert.equal(await withLocalFixtureOwner(input,()=>42,sdk),42);
 assert.deepEqual(calls,[{scope:'local'}]);
 await assert.rejects(withLocalFixtureOwner({...input,url:'https://example.invalid'},()=>assert.fail(),sdk));
 await assert.rejects(withLocalFixtureOwner({...input,publicKey:'sb_secret_fixture'},()=>assert.fail(),sdk));
});
test('wrong verified owner aborts before mutation and clears its session',async()=>{
 let cleared=false;const confirmed={...user,email_confirmed_at:'yes'};
 const sdk=()=>({auth:{signInWithPassword:async()=>({data:{user:confirmed,session:{user:confirmed}}}),getUser:async()=>({data:{user:{...confirmed,id:B}}}),signOut:async()=>{cleared=true;return {}}}});
 await assert.rejects(withLocalFixtureOwner(input,()=>assert.fail('unexpected mutation'),sdk));assert.ok(cleared);
});
test('owner fixtures omit system fields, verify exact records, and target exact cleanup IDs',async()=>{
 const project={id:'p',name:'Project'},tasks=[{id:'t',project_id:'p',title:'Task'}],calls=[];
 const client={from(table){let selected=[],mode;const query={
 insert(value){mode='insert';selected=Array.isArray(value)?value:[value];calls.push([table,mode,value]);return query;},
 delete(){mode='delete';calls.push([table,mode]);return query;},
 eq(key,value){calls.push(['eq',key,value]);if(key==='id')selected=[{id:value}];return query;},
 in(key,values){calls.push(['in',key,values]);selected=values.map(id=>({id}));return query;},
 async select(){return {data:selected.map(x=>({id:x.id,owner_id:A}))}}};return query;}};
 await seedOwnedWorkspace(client,A,project,tasks);await removeOwnedWorkspace(client,A,project,tasks);
 assert.deepEqual(calls,[['projects','insert',project],['tasks','insert',tasks],['tasks','delete'],['eq','owner_id',A],['in','id',['t']],['projects','delete'],['eq','owner_id',A],['eq','id','p']]);
 await assert.rejects(seedOwnedWorkspace(client,A,{...project,owner_id:A},tasks));
});

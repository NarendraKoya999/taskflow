import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createDeletionHandler} from '../ui/delete-account.mjs';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const PA='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',PB='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const TA='cccccccc-cccc-4ccc-8ccc-cccccccccccc',TB='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const original=await readFile(new URL('../supabase/migrations/20261223000100_create_workspace.sql',import.meta.url),'utf8');
const next=await readFile(new URL('../supabase/migrations/20261223152534_account_deletion.sql',import.meta.url),'utf8');
test('atomic Auth deletion cascades own tasks and projects; other owner and project restriction preserved',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;insert into auth.users values ('${A}'),('${B}');`);
  await db.exec(original);await db.exec(next);
  for(const [owner,p,t] of [[A,PA,TA],[B,PB,TB]]){
   await db.query("insert into public.projects(id,owner_id,name) values($1,$2,'Synthetic')",[p,owner]);
   await db.query("insert into public.tasks(id,owner_id,project_id,title) values($1,$2,$3,'Synthetic')",[t,owner,p]);
  }
  await db.query("insert into public.tasks(owner_id,title) values($1,'Unassigned')",[A]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[A]);await db.exec('set role authenticated');
  await assert.rejects(db.query('delete from public.projects where id=$1',[PA]),{code:'23503'});
  await assert.rejects(db.query('delete from auth.users where id=$1',[B]),{code:'42501'});
  await db.exec('reset role');
  await db.exec('begin');await db.query('delete from auth.users where id=$1',[A]);await db.exec('rollback');
  assert.equal((await db.query('select id from public.tasks where owner_id=$1',[A])).rows.length,2);
  await db.query('delete from auth.users where id=$1',[A]);
  assert.deepEqual((await db.query('select id from public.tasks')).rows,[{id:TB}]);
  assert.deepEqual((await db.query('select id from public.projects')).rows,[{id:PB}]);
  assert.deepEqual((await db.query('select id from auth.users')).rows,[{id:B}]);
  await db.exec('set role authenticated');
  assert.deepEqual((await db.query('select id from public.tasks')).rows,[]);
  await assert.rejects(db.query("insert into public.tasks(title) values('stale')"),{code:'23503'});
  await assert.rejects(db.query("insert into public.projects(name) values('stale')"),{code:'23503'});
 }finally{await db.close();}
});
const body={password:'synthetic',confirmation:'DELETE'};
function fixture({wrong=false,foreign=false,badSession=false,revokeError=false,deleteError=false}={}){
 const calls=[];const user={id:A,email:'taskflow-delete-12345678-1234-1234-1234-123456789abc-a@example.invalid',email_confirmed_at:'yes'};
 const sdk=(_url,key)=>key==='admin'?{auth:{admin:{deleteUser:async(id,soft)=>{calls.push(['delete',id,soft]);return deleteError?{error:true}:{data:{user}};}}}}:{auth:{
  getUser:async(token)=>{calls.push(['get',token]);return badSession?{error:true}:{data:{user}};},
  signInWithPassword:async({email,password})=>{calls.push(['reauth',email]);return wrong||password!=='synthetic'?{error:true}:{data:{user:{...user,id:foreign?B:A},session:{}}};},
  signOut:async({scope})=>{calls.push(['signout',scope]);return revokeError?{error:true}:{};}
 }};
 return {calls,remove:createDeletionHandler({url:'local',publicKey:'public',adminKey:'admin'},sdk)};
}
test('exact confirmation, no target injection and authorized identity only',async()=>{
 const {remove,calls}=fixture();
 assert.equal(await remove({token:'a',body:{...body,ownerId:B}}),400);
 assert.equal(await remove({token:'a',body:{...body,confirmation:'delete'}}),400);
 assert.equal(calls.length,0);
 assert.equal(await remove({token:'a',body}),204);
 assert.deepEqual(calls.at(-1),['delete',A,false]);
});
test('bad token, wrong password, mismatched identity or revoke failure never deletes',async()=>{
 for(const opts of [{badSession:true},{wrong:true},{foreign:true},{revokeError:true}]){
  const {remove,calls}=fixture(opts);assert.equal(await remove({token:'a',body}),opts.revokeError?503:401);assert.ok(!calls.some(x=>x[0]==='delete'));
 }
});
test('admin failure is uncertain rather than false success',async()=>{const {remove}=fixture({deleteError:true});assert.equal(await remove({token:'a',body}),503);});

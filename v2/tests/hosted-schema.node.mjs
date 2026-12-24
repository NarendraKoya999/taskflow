import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
const expected={
 '20261223000100_create_workspace.sql':'abcf2ad5987e8e7c2ecbc162b2f24851fcb967d8ae4d6ba9b03741ac48e52ee2',
 '20261223152534_account_deletion.sql':'9bf274e627b849c6ea35ce1d91ae05630a90aa13dd3744a93e22277b3d186350',
 '20261224104718_restrict_service_role.sql':'833845d734a34dd8e81cdb27b1f28c2a747d6d06831993e41bf760578b02f376'
};
const dir=new URL('../supabase/migrations/',import.meta.url);
test('canonical version and SQL integrity matches reviewed migration sequence',async()=>{
 assert.deepEqual((await readdir(dir)).filter(x=>x.endsWith('.sql')).sort(),Object.keys(expected));
 for(const [file,hash] of Object.entries(expected))assert.equal(createHash('sha256').update((await readFile(new URL(file,dir),'utf8')).replaceAll('\r\n','\n')).digest('hex'),hash);
});
test('canonical hardened sequence permits owner writes and admin readback only, preserving cascade and cross-owner FK',async()=>{
 const db=new PGlite(),A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth;create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
    alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
    alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;
    insert into auth.users values ('${A}'),('${B}');`);
  for(const file of Object.keys(expected))await db.exec(await readFile(new URL(file,dir),'utf8'));
  const owner=async id=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated');};
  await owner(A);const pa=(await db.query("insert into projects(name) values('A') returning id")).rows[0].id;
  await db.query("insert into tasks(project_id,title) values($1,'A task')",[pa]);await db.query("insert into tasks(title) values('unassigned')");
  await owner(B);const pb=(await db.query("insert into projects(name) values('B') returning id")).rows[0].id;await db.query("insert into tasks(project_id,title) values($1,'B task')",[pb]);
  assert.equal((await db.query('select count(*)::int n from tasks')).rows[0].n,1);
  await assert.rejects(db.query("insert into tasks(project_id,title) values($1,'foreign')",[pa]),{code:'23503'});
  await assert.rejects(db.query('delete from projects where id=$1',[pb]),{code:'23503'});
  await db.exec('reset role; set role service_role');
  assert.equal((await db.query('select count(*)::int n from tasks')).rows[0].n,3);
  for(const query of ['delete from tasks',"insert into projects(name) values('forbidden')","update tasks set title='forbidden'","truncate tasks"])await assert.rejects(db.query(query),{code:'42501'});
  await db.exec('reset role');
  assert.equal((await db.query("select has_function_privilege('service_role','public.v2_touch_updated_at()','EXECUTE') has_exec")).rows[0].has_exec,false);
  await db.query('delete from auth.users where id=$1',[A]);await db.exec('set role service_role');
  assert.deepEqual((await db.query('select owner_id from tasks')).rows,[{owner_id:B}]);
  assert.deepEqual((await db.query('select owner_id from projects')).rows,[{owner_id:B}]);
  await db.exec('reset role; set role anon');await assert.rejects(db.query('select * from tasks'),{code:'42501'});
 }finally{await db.close();}
});

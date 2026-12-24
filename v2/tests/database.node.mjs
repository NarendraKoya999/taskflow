import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const A='11111111-1111-4111-8111-111111111111';
const B='22222222-2222-4222-8222-222222222222';
const PA='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PB='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const TA='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const TB='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const sql = await readFile(new URL('../supabase/migrations/20261223000100_create_workspace.sql',import.meta.url),'utf8');

async function fresh() {
  const db=new PGlite();
  try {
    // Minimal Supabase role and UID fixture; no real project, JWT processing or network.
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon,authenticated;
      grant execute on function auth.uid() to anon,authenticated;
      insert into auth.users values ('${A}'),('${B}');`);
    // Deliberately simulate permissive managed-project default grants.
    await db.exec('alter default privileges in schema public grant all on tables to anon,authenticated;');
    await db.exec(sql);
    return db;
  } catch (err) { await db.close(); throw err; }
}
async function role(db, who, uid='') {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);
  await db.exec('set role '+who);
}
const rows = async (db, text, params=[]) => (await db.query(text,params)).rows;
const count = async (db, text, params=[]) => (await rows(db,text,params)).length;
async function seed(db) {
  for(const [uid,p,t] of [[A,PA,TA],[B,PB,TB]]){
    await role(db,'authenticated',uid);
    await db.query('insert into projects(id,name) values($1,$2)',[p,'Project '+uid[0]]);
    await db.query('insert into tasks(id,project_id,title) values($1,$2,$3)',[t,p,'Task '+uid[0]]);
  }
}
test('fresh isolated migration enables RLS and removes anonymous/default broad grants',async()=>{
  const db=await fresh();
  try {
    assert.deepEqual(await rows(db,"select relname,relrowsecurity from pg_class where relname in ('projects','tasks') order by relname"),[
      {relname:'projects',relrowsecurity:true},{relname:'tasks',relrowsecurity:true}]);
    await role(db,'anon');
    for(const table of ['projects','tasks']){
      await assert.rejects(rows(db,'select * from '+table),{code:'42501'});
      await assert.rejects(rows(db,'delete from '+table),{code:'42501'});
      await assert.rejects(rows(db,'insert into '+table+' default values'),{code:'42501'});
    }
    await role(db,'authenticated');
    assert.equal(await count(db,'select * from projects'),0);
    await assert.rejects(rows(db,"insert into projects(name) values('no identity')"));
  } finally {await db.close();}
});
test('two-user CRUD isolation, FK isolation and immutable system columns',async()=>{
  const db=await fresh();
  try {
    await seed(db);
    await role(db,'authenticated',A);
    assert.deepEqual((await rows(db,'select id from projects')).map(x=>x.id),[PA]);
    assert.deepEqual((await rows(db,'select id from tasks')).map(x=>x.id),[TA]);
    assert.equal(await count(db,'update tasks set title=$1 where id=$2 returning id',['hijack',TB]),0);
    assert.equal(await count(db,'delete from tasks where id=$1 returning id',[TB]),0);
    assert.equal(await count(db,"update projects set name='hijack' where id=$1 returning id",[PB]),0);
    assert.equal(await count(db,'delete from projects where id=$1 returning id',[PB]),0);
    await assert.rejects(rows(db,'insert into tasks(project_id,title) values($1,$2)',[PB,'cross-owner']),{code:'23503'});
    await assert.rejects(rows(db,'update tasks set project_id=$1 where id=$2',[PB,TA]),{code:'23503'});
    for (const s of [
      "update tasks set owner_id = '"+B+"' where id = '"+TA+"'",
      "update projects set owner_id = '"+B+"' where id = '"+PA+"'",
      "update tasks set created_at = now() where id = '"+TA+"'",
      "update tasks set id = gen_random_uuid() where id = '"+TA+"'",
      "insert into tasks(owner_id,title) values ('"+B+"','cross-owner')",
      "insert into projects(owner_id,name) values ('"+B+"','cross-owner')",
      "truncate projects,tasks"
    ]) await assert.rejects(rows(db,s),{code:'42501'});
    assert.equal(await count(db,"update tasks set title='Updated', status='done', priority='high', due_date='2026-12-24' where id=$1 returning id",[TA]),1);
    assert.deepEqual(await rows(db,'select title,status,priority,due_date::text from tasks'),[{title:'Updated',status:'done',priority:'high',due_date:'2026-12-24'}]);
    await assert.rejects(rows(db,'delete from projects where id=$1',[PA]), e => ['23001','23503'].includes(e.code) && e.constraint === 'tasks_project_id_owner_id_fkey');
    assert.equal(await count(db,'update tasks set project_id=null where id=$1 returning id',[TA]),1);
    assert.equal(await count(db,'delete from tasks where id=$1 returning id',[TA]),1);
    assert.equal(await count(db,'delete from projects where id=$1 returning id',[PA]),1);
    await role(db,'authenticated',B);
    assert.deepEqual((await rows(db,'select id from tasks')).map(x=>x.id),[TB]);
    assert.deepEqual((await rows(db,'select id from projects')).map(x=>x.id),[PB]);
    assert.equal(await count(db,"update tasks set title='B update' where id=$1 returning id",[TB]),1);
    assert.equal(await count(db,'delete from tasks where id=$1 returning id',[TB]),1);
    assert.equal(await count(db,'delete from projects where id=$1 returning id',[PB]),1);
  } finally {await db.close();}
});
test('database validation, timestamps and duplicate create handling',async()=>{
  const db=await fresh();
  try {
    await seed(db);await role(db,'authenticated',A);
    for(const [q,p] of [
      ['insert into projects(name) values($1)',[' ']],
      ['insert into tasks(title) values($1)',['x'.repeat(101)]],
      ['insert into tasks(title) values($1)',[' padded ']],
      ['insert into tasks(title,status) values($1,$2)',['test','unknown']],
      ['insert into tasks(title,priority) values($1,$2)',['test','urgent']],
      ["insert into tasks(title,due_date) values('test','infinity')",[]]
    ]) await assert.rejects(rows(db,q,p),{code:'23514'});
    await assert.rejects(rows(db,'insert into tasks(id,title) values($1,$2)',[TA,'retry']),{code:'23505'});
    const before=(await rows(db,'select updated_at from tasks where id=$1',[TA]))[0].updated_at;
    await new Promise(r=>setTimeout(r,12));
    await rows(db,"update tasks set title='Changed' where id=$1",[TA]);
    const after=(await rows(db,'select updated_at from tasks where id=$1',[TA]))[0].updated_at;
    assert.ok(+new Date(after)>+new Date(before));
  } finally {await db.close();}
});
test('embedded backup restore preserves tasks and ownership isolation',async()=>{
  const db=await fresh();
  let dump;
  try {await seed(db);await db.exec('reset role');dump=await db.dumpDataDir();} finally {await db.close();}
  const restored=new PGlite({loadDataDir:dump});
  try {
    await role(restored,'authenticated',A);
    assert.deepEqual((await rows(restored,'select id from tasks')).map(x=>x.id),[TA]);
    await role(restored,'authenticated',B);
    assert.deepEqual((await rows(restored,'select id from tasks')).map(x=>x.id),[TB]);
  } finally {await restored.close();}
});

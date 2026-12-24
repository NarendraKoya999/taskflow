// Backup/restore exercise of two NEW, non-API PostgreSQL databases in the exact
// disposable local Docker container. Never dump the live local app DB or real users.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {validateRun,verifyDocker,PROJECT} from './guard.mjs';
import {verifyArchive,sha256,reconcilePlan} from './backup-restore-core.mjs';
import {createDeletionLedger} from '../privacy/deletion-ledger.mjs';
const BASE=new URL('../supabase/migrations/20261223000100_create_workspace.sql',import.meta.url);
const DELETE=new URL('../supabase/schema-checkpoints/account-deletion.sql',import.meta.url);
const container='supabase_db_'+PROJECT;
const pass=s=>console.log('PASS '+s);
const args=process.argv.slice(2);
const ledgerMode=args.length===2&&args[0]==='--run-disposable'&&args[1]==='--with-ledger';
let phase='local preflight';
const conn=['-h','/var/run/postgresql','-p','5432','-U','postgres','-w'];
const random=()=>randomUUID().replaceAll('-','');
const names={src:'tf_v2_dr_src_'+random(),dst:'tf_v2_dr_dst_'+random()};
const isDrill=db=>Object.values(names).includes(db)&&/^tf_v2_dr_(src|dst)_[a-f0-9]{32}$/.test(db);
function docker(args,input){
 return execFileSync('docker',['exec','-i',container,...args],{input,stdio:['pipe','pipe','pipe'],timeout:90000,maxBuffer:16*1024*1024});
}
function query(db,sql){
 if(!isDrill(db))throw Error('Unexpected drill DB.');
 return docker(['psql',...conn,'-d',db,'-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose'],sql).toString().trim();
}
function manage(db,op){
 if(!isDrill(db)||!['create','restrict','drop'].includes(op))throw Error('Unexpected drill DB management.');
 // The maintenance DB is used solely for exact CREATE/DROP/REVOKE DATABASE;
 // no application rows/tables are read or written.
 const sql=op==='create'?'create database '+db+' template template0;':op==='restrict'?'revoke connect on database '+db+' from public, anon, authenticated;':'drop database '+db+';';
 docker(['psql',...conn,'-d','postgres','-X','-qAt','-v','ON_ERROR_STOP=1'],sql);
}
function denied(db,sql,code){
 assert.throws(()=>query(db,sql),err=>String(err.stderr||'').includes('ERROR:  '+code+':')||new RegExp('ERROR:\\s+'+code+':').test(String(err.stderr||'')));
}
function readState(db){
 return JSON.parse(query(db,`select json_build_object(
 'users',(select coalesce(json_agg(id order by id),'[]'::json) from auth.users),
 'projects',(select coalesce(json_agg(p order by id),'[]'::json) from public.projects p),
 'tasks',(select coalesce(json_agg(t order by id),'[]'::json) from public.tasks t));`));
}
async function main(){
 validateRun(process.env,ledgerMode?['--run-disposable']:args);verifyDocker();
 const actual=execFileSync('docker',['inspect','--format','{{json .NetworkSettings.Ports}}',container],{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','ignore']});
 assert.ok(Object.values(JSON.parse(actual)||{}).flat().some(p=>p?.HostPort==='16422'));
 const created=[];let temp,ledgerDir,witnessDir,ledgerConfig,expectedCheckpoint,passed=false,elapsed;
 const A=randomUUID(),B=randomUUID(),PA=randomUUID(),PB=randomUUID(),TA=randomUUID(),TB=randomUUID(),UB=randomUUID();
 const {src,dst}=names;
 try{
  phase='create isolated source and restore databases';
  for(const db of [src,dst]){manage(db,'create');created.push(db);manage(db,'restrict');}
  for(const db of created){
   assert.equal(query(db,`select has_database_privilege('authenticated',current_database(),'CONNECT') or has_database_privilege('anon',current_database(),'CONNECT');`),'f');
   assert.equal(query(db,'select current_database();'),db);
  }
  // Minimal Auth identity fixture; no GoTrue credentials, tokens, mail, or storage.
  query(src,`create schema auth;create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  query(src,await readFile(BASE,'utf8'));query(src,await readFile(DELETE,'utf8'));
  query(src,`insert into auth.users values ('${A}'),('${B}');
  insert into public.projects(id,owner_id,name) values ('${PA}','${A}','Fictional A'),('${PB}','${B}','Fictional B');
  insert into public.tasks(id,owner_id,project_id,title,status,priority,due_date) values
   ('${TA}','${A}','${PA}','A assigned','todo','high','2026-12-24'),
   ('${TB}','${B}','${PB}','B assigned','done','medium','2026-12-25'),
   ('${UB}','${B}',null,'B unassigned','in_progress','low',null);`);
  const baseline=readState(src);assert.equal(baseline.users.length,2);assert.equal(baseline.projects.length,2);assert.equal(baseline.tasks.length,3);
  phase='create and validate PostgreSQL archive';
  const snapshotAt=Date.now(),backupStart=performance.now();
  const archive=docker(['pg_dump',...conn,'--format=custom','--no-owner','--dbname',src]);
  const digest=sha256(archive);verifyArchive(archive,digest);
  temp=await mkdtemp(join(tmpdir(),'taskflow-v2-dr-'));
  const file=join(temp,'synthetic.dump');await writeFile(file,archive,{mode:0o600,flag:'wx'});
  const restoredBytes=verifyArchive(await readFile(file),digest);
  const backupSecs=(performance.now()-backupStart)/1000;
  pass('custom PostgreSQL archive created, SHA-256 verified ('+archive.length+' bytes; '+backupSecs.toFixed(2)+' s)');
  phase='record independent deletion after backup';
  if(ledgerMode){
   // Independent of the synthetic PostgreSQL archive; separate temporary roots.
   // Same machine only: not off-host disaster survivability.
   ledgerDir=await mkdtemp(join(tmpdir(),'taskflow-v2-ledger-'));
   witnessDir=await mkdtemp(join(tmpdir(),'taskflow-v2-witness-'));
   ledgerConfig={journal:join(ledgerDir,'journal.jsonl'),witness:join(witnessDir,'witness.jsonl'),key:randomBytes(32),ledgerId:randomUUID()};
   const ledger=createDeletionLedger(ledgerConfig);await ledger.initialize();
   const intent=await ledger.intent(A);
   const reopened=createDeletionLedger(ledgerConfig);assert.deepEqual(await reopened.checkpoint(),intent);
   await assert.rejects(reopened.restorePlan({expected:intent,owners:baseline.users}));
   pass('durable independent intent survives reopening; incomplete deletion blocks restore');
  }
  query(src,`delete from auth.users where id='${A}';`);
  const current=readState(src);assert.deepEqual(current.users,[B]);assert.equal(current.projects.length,1);assert.equal(current.tasks.length,2);
  // A live deployment would need a durable externally retained, access-controlled
  // deletion ledger, backed independently, and verified before reconnecting traffic.
  const receipts=[{ownerId:A,deletedAt:Date.now()}];
  if(ledgerMode){
   assert.deepEqual(current.projects,baseline.projects.filter(row=>row.owner_id!==A));
   assert.deepEqual(current.tasks,baseline.tasks.filter(row=>row.owner_id!==A));
   expectedCheckpoint=await createDeletionLedger(ledgerConfig).complete(A);
   assert.equal(expectedCheckpoint.seq,2);
   pass('exact source deletion confirmed and durable completion checkpoint recorded');
  }
  phase='restore archive to independent database';
  const restoreStart=performance.now();
  docker(['pg_restore',...conn,'--single-transaction','--exit-on-error','--no-owner','--dbname',dst],restoredBytes);
  const recovered=readState(dst);assert.deepEqual(recovered,baseline);
  pass('separate database restore matches exact pre-deletion rows, owners, values and timestamps');
  phase='reconcile deleted account before any access';
  const purge=ledgerMode?await createDeletionLedger(ledgerConfig).restorePlan({expected:expectedCheckpoint,owners:recovered.users}):reconcilePlan(receipts,baseline.users,snapshotAt);assert.deepEqual(purge,[A]);
  query(dst,`begin;delete from auth.users where id in ('${purge.join("','")}');commit;`);
  assert.deepEqual(readState(dst),current);
  pass('deletion receipt replay removes restored account and records; surviving data exactly matches source');
  if(ledgerMode){
   const reopened=createDeletionLedger(ledgerConfig);
   assert.deepEqual(await reopened.restorePlan({expected:expectedCheckpoint,owners:readState(dst).users}),[]);
   // Compare a retained trusted head with stale/missing ledger evidence.
   const witness=await readFile(ledgerConfig.witness);
   await writeFile(ledgerConfig.witness,witness.subarray(0,-4));
   await assert.rejects(reopened.restorePlan({expected:expectedCheckpoint,owners:baseline.users}));
   await writeFile(ledgerConfig.witness,witness);
   assert.deepEqual(await reopened.restorePlan({expected:expectedCheckpoint,owners:baseline.users}),[A]);
   const raw=await readFile(ledgerConfig.journal,'utf8');assert.ok(!raw.includes(A)&&!raw.includes(B));
   pass('repeat reconciliation is idempotent; inconsistent witness blocks restore; raw owner IDs absent');
  }
  phase='verify restored constraints and access rules';
  const role=id=>`set role authenticated;select set_config('request.jwt.claim.sub','${id}',false);`;
  assert.equal(query(dst,role(B)+'select id from public.projects;').split(/\r?\n/).at(-1),PB);
  const bTasks=query(dst,role(B)+'select id from public.tasks order by id;').split(/\r?\n/).slice(1);
  assert.deepEqual(bTasks,[TB,UB].sort());
  assert.equal(query(dst,role(A)+'select count(*) from public.tasks;').split(/\r?\n/).at(-1),'0');
  assert.equal(query(dst,role(A)+'select count(*) from public.projects;').split(/\r?\n/).at(-1),'0');
  denied(dst,role(A)+"insert into public.tasks(title) values ('denied');",'23503');
  denied(dst,role(A)+"insert into public.projects(name) values ('denied');",'23503');
  denied(dst,role(B)+"delete from public.projects where id='"+PB+"';",'23503');
  denied(dst,"set role anon;select * from public.tasks;",'42501');
  denied(dst,role(B)+"update public.tasks set owner_id='"+A+"' where id='"+TB+"';",'42501');
  assert.equal(query(dst,role(B)+"update public.tasks set title='restored owner write' where id='"+TB+"' returning title;").split(/\r?\n/).at(-1),'restored owner write');
  assert.equal(query(dst,"select has_database_privilege('authenticated',current_database(),'CONNECT') or has_database_privilege('anon',current_database(),'CONNECT');"),'f');
  elapsed=(performance.now()-restoreStart)/1000;
  pass('restored RLS, grants, owner immutability, stale identity rejection and project FK verified');
  passed=true;
 }finally{
  phase=passed?'exact temporary database and archive cleanup':phase;
  let cleanup=true;
  for(const db of created.reverse())try{manage(db,'drop');}catch{cleanup=false;console.error('Temporary synthetic drill database cleanup requires review: '+db);}
  for(const dir of [temp,ledgerDir,witnessDir].filter(Boolean))try{await rm(dir,{recursive:true,force:true});}catch{cleanup=false;console.error('Temporary synthetic drill artifact cleanup requires review.');}
  if(!cleanup)throw Error('Exact drill cleanup incomplete.');
 }
 pass(ledgerMode?'both synthetic databases, archive and ledger artifacts removed; application database untouched':'both synthetic databases and temporary archive removed; application database untouched');
 console.log('Measured synthetic recovery through reconciliation and security checks: '+elapsed.toFixed(2)+' seconds (not a production RTO/RPO).');
 console.log(ledgerMode?'REAL LOCAL DURABLE DELETION LEDGER DRILL PASSED. Hosted independent storage, live endpoint integration, full Auth and retention remain separate.':'REAL LOCAL POSTGRES BACKUP/RESTORE GATE PASSED. Full Auth, hosted backups, durable deletion ledger and retention remain separate.');
}
main().catch(()=>{console.error((ledgerMode?'REAL LOCAL DURABLE DELETION LEDGER DRILL NOT PASSED: ':'REAL LOCAL BACKUP/RESTORE GATE NOT PASSED: ')+phase+'.');process.exitCode=1;});

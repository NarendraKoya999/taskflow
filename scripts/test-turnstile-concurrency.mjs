// Local-only concurrency test. No external database URL or credentials accepted.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";

const exec = promisify(execFile);
const container = "supabase_db_taskflow-db-test";
const prefix = randomBytes(12).toString("hex");
const table = "taskflow_private.turnstile_redemptions";
const lock = "locktype='advisory' and classid=741029 and objid=15002 and objsubid=2";
const hash = n => prefix + n.toString(16).padStart(40, "0");
const tag = "tf-replay-" + prefix;
const base = ["exec", container, "psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"];
async function sql(query, name = "control") {
  const { stdout } = await exec("docker", [
    ...base.slice(0, 1), "-e", "PGAPPNAME=" + tag + "-" + name,
    "-e", "PGOPTIONS=-c statement_timeout=60000 -c lock_timeout=50000",
    ...base.slice(1), "-c", query
  ], { timeout: 70000, maxBuffer: 1024 * 1024 });
  return stdout.trim();
}
const counts = () => sql("select (select count(*) from public.waitlist_subscribers), (select count(*) from public.contact_inquiries)");
const ledger = () => sql("select count(*) from " + table);
const cleanup = () => sql("delete from " + table + " where left(token_hash,24)='" + prefix + "'");
const redeem = (h, name) => sql("set role service_role; select public.taskflow_redeem_turnstile_token('" + h + "')", name);
async function until(query, expected, label) {
  const end = Date.now() + 25000;
  while (Date.now() < end) {
    if (Number(await sql(query)) === expected) return;
    await sleep(200);
  }
  throw new Error("Timed out observing " + label);
}
function lockCount(name, granted) {
  return "select count(*) from pg_locks l join pg_stat_activity a using(pid) where " +
    lock + " and l.database=(select oid from pg_database where datname=current_database())" +
    " and a.application_name like '" + tag + "-" + name + "%' and l.granted=" + granted;
}
// The holder waits until all expected sessions are actually queued on the lock.
// A bounded server-side loop releases the transaction even on failure.
async function contend(label, operations) {
  const workerName = label + "-worker";
  const holderName = label + "-holder";
  const waitQuery = lockCount(workerName, false);
  const holderSql = "begin; select pg_advisory_xact_lock(741029,15002); " +
    "do $barrier$ declare deadline timestamptz := clock_timestamp()+interval '35 seconds'; n bigint; begin loop " +
    "perform pg_stat_clear_snapshot(); select count(*) into n from (" + waitQuery.replace("select count(*)", "select l.pid") + ") q; " +
    "exit when n=" + operations.length + "; if clock_timestamp()>deadline then raise exception 'Barrier timeout'; end if; " +
    "perform pg_sleep(0.1); end loop; end $barrier$; commit;";
  const holder = sql(holderSql, holderName);
  // Attach a rejection handler immediately, including while polling.
  holder.catch(() => {});
  const workers = [];
  try {
    await until(lockCount(holderName, true), 1, "barrier holder");
    for (const [i, op] of operations.entries()) {
      workers.push(op(workerName + "-" + i));
      workers.at(-1).catch(() => {});
    }
    await holder;
    const results = await Promise.all(workers);
    console.log("PASS: " + label + " — " + operations.length + " sessions observed waiting on redemption lock");
    return results;
  } finally {
    await Promise.allSettled([holder, ...workers]);
  }
}
function expectResults(results, expected) {
  assert.deepEqual([...results].sort(), [...expected].sort());
}
const inspection = await exec("docker", ["inspect", "--format", "{{.State.Running}}", container]);
assert.equal(inspection.stdout.trim(), "true");
assert.equal(await sql("select current_database() || '|' || current_user"), "postgres|postgres");
assert.equal(await ledger(), "0", "Requires an empty isolated ledger; do not clear unknown records.");
const baseline = await counts();
console.log("Synthetic run prefix: " + prefix);
console.log("Lead baseline: " + baseline);
try {
  const same = await contend("same", Array.from({length:10}, () => name => redeem(hash(1),name)));
  expectResults(same, ["redeemed", ...Array(9).fill("duplicate")]);
  assert.equal(await ledger(), "1");
  console.log("PASS: same fingerprint — 1 redeemed, 9 duplicate");
  await cleanup();

  const distinct = await contend("distinct", Array.from({length:10}, (_,i) => name => redeem(hash(i+1),name)));
  expectResults(distinct, Array(10).fill("redeemed"));
  assert.equal(await ledger(), "10");
  console.log("PASS: distinct fingerprints — 10 redeemed");
  await cleanup();

  await sql("insert into " + table + " select '" + prefix + "'||lpad(to_hex(i),40,'0'), now(), now()+interval '10 minutes' from generate_series(1,9999) s(i)");
  assert.equal(await ledger(), "9999");
  const full = await contend("capacity", Array.from({length:10}, (_,i) => name => redeem(hash(10000+i),name)));
  expectResults(full, ["redeemed", ...Array(9).fill("capacity")]);
  assert.equal(await ledger(), "10000");
  assert.equal(await redeem(hash(1),"duplicate-full"),"duplicate");
  console.log("PASS: final slot — 1 redeemed, 9 capacity; duplicate still rejected");
  await cleanup();

  await sql("insert into " + table + " values ('"+hash(1)+"',now()-interval '11 minutes',now()-interval '1 minute')");
  const mixed = await contend("cleanup", [
    name => sql("select taskflow_private.prune_turnstile_redemptions()", name),
    name => redeem(hash(2),name)
  ]);
  assert.equal(mixed[1],"redeemed");
  // Scheduled Cron could have removed the expired seed while the barrier was starting.
  assert.ok(["0","1"].includes(mixed[0]));
  assert.equal(await sql("select count(*) from "+table+" where token_hash='"+hash(1)+"'"),"0");
  assert.equal(await sql("select count(*) from "+table+" where token_hash='"+hash(2)+"'"),"1");
  console.log("PASS: cleanup and redemption contention — expired absent, fresh retained");

  assert.equal(await sql("select count(*) from pg_locks l join pg_stat_activity a using(pid) where "+lock+" and a.application_name like '"+tag+"-%'"),"0");
  console.log("PASS: no residual test advisory locks");
} finally {
  await cleanup();
  assert.equal(await ledger(),"0");
  assert.equal(await counts(),baseline);
  console.log("PASS: synthetic ledger cleaned; lead counts unchanged: "+baseline);
}
console.log("PASS: concurrent redemption suite");

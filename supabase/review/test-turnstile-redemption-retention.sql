-- Local-only tests. All seeded fingerprints are rolled back.
begin isolation level read committed;
do $$
declare
  v_role text;
begin
  if exists (select 1 from taskflow_private.turnstile_redemptions)
  then raise exception 'Expected empty isolated ledger'; end if;
  foreach v_role in array array['anon','authenticated','service_role'] loop
    if has_function_privilege(v_role, 'taskflow_private.prune_turnstile_redemptions()', 'EXECUTE')
    then raise exception 'Unexpected prune grant for %', v_role; end if;
  end loop;
  if not exists (select 1 from cron.job
    where jobname = 'taskflow-prune-turnstile-redemptions'
      and username = 'postgres' and database = current_database()
      and schedule = '*/5 * * * *' and active)
  then raise exception 'Expected active postgres-owned cleanup job'; end if;
  raise notice 'PASS: restricted cleanup and active scheduled job';
end $$;
select pg_advisory_xact_lock(741029,15002);
-- Seed 9,999 fingerprints including exactly one expired row.
insert into taskflow_private.turnstile_redemptions(token_hash, redeemed_at, expires_at)
select lpad(to_hex(i),64,'0'),
       case when i=1 then now()-interval '11 minutes' else now() end,
       case when i=1 then now()-interval '1 minute' else now()+interval '10 minutes' end
from generate_series(1,9999) as s(i);
set local role service_role;
do $$
begin
  if public.taskflow_redeem_turnstile_token(repeat('a',64)) is distinct from 'redeemed'
  then raise exception 'Last capacity slot not admitted'; end if;
  if public.taskflow_redeem_turnstile_token(repeat('b',64)) is distinct from 'capacity'
  then raise exception 'Capacity exceeded'; end if;
  if public.taskflow_redeem_turnstile_token(repeat('a',64)) is distinct from 'duplicate'
  then raise exception 'Duplicate at capacity not detected'; end if;
  if public.taskflow_redeem_turnstile_token(lpad('1',64,'0')) is distinct from 'duplicate'
  then raise exception 'Expired but unpruned fingerprint accepted'; end if;
  if (select count(*) from taskflow_private.turnstile_redemptions) <> 10000
  then raise exception 'Wrong capacity count'; end if;
  raise notice 'PASS: final slot, capacity rejection, duplicate priority and expired row still reserved';
  begin
    perform taskflow_private.prune_turnstile_redemptions();
    raise exception 'Service role executed cleanup';
  exception when insufficient_privilege then
    raise notice 'PASS: service_role cleanup denied';
  end;
end $$;
reset role;
do $$
begin
  if taskflow_private.prune_turnstile_redemptions() <> 1
  then raise exception 'Expected exactly one expired fingerprint removed'; end if;
  if exists (select 1 from taskflow_private.turnstile_redemptions where token_hash=lpad('1',64,'0'))
     or not exists (select 1 from taskflow_private.turnstile_redemptions where token_hash=lpad('2',64,'0'))
     or (select count(*) from taskflow_private.turnstile_redemptions) <> 9999
  then raise exception 'Unexpected pruning result'; end if;
  if taskflow_private.prune_turnstile_redemptions() <> 0
  then raise exception 'Unexpected second pruning result'; end if;
  raise notice 'PASS: expired row removed, fresh rows retained, second prune no-op';
end $$;
set local role service_role;
do $$
declare
  v_result text;
  v_count bigint;
begin
  v_result := public.taskflow_redeem_turnstile_token(repeat('b',64));
  if v_result is distinct from 'redeemed'
  then raise exception 'Freed slot redemption returned %, expected redeemed', v_result; end if;
  select count(*) into v_count from taskflow_private.turnstile_redemptions;
  if v_count <> 10000
  then raise exception 'Post-redemption count %, expected 10000', v_count; end if;
  raise notice 'PASS: freed slot reused without exceeding capacity';
end $$;
reset role;
rollback;

begin isolation level repeatable read;
set local role service_role;
do $$
begin
  if public.taskflow_redeem_turnstile_token(repeat('c',64)) is distinct from 'unavailable'
  then raise exception 'Unsupported isolation accepted'; end if;
  raise notice 'PASS: unsupported isolation fails closed';
end $$;
rollback;
select count(*) as remaining_redemptions from taskflow_private.turnstile_redemptions;

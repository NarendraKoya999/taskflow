-- Local disposable database only. All seeded rows roll back.
begin;
do $$
begin
  if exists (select 1 from taskflow_private.client_submission_limits) then
    raise exception 'Expected empty disposable client counter table';
  end if;
  if exists (
    select 1 from (values ('anon'),('authenticated'),('service_role')) as roles(role_name)
    where has_function_privilege(role_name,
      'taskflow_private.prune_client_submission_limits()', 'EXECUTE')
  ) then raise exception 'Unexpected cleanup permission'; end if;
end;
$$;

-- Bulk seed is deliberate, to test the actual production-sized ceiling.
insert into taskflow_private.client_submission_limits
  (endpoint,client_hash,window_start,hits)
select 'waitlist', lpad(to_hex(i),64,'0'),
  case when i=1 then clock_timestamp()-interval '25 hours'
       else date_trunc('minute',clock_timestamp()) end, 1
from generate_series(1,49999) as g(i);

set local role service_role;
do $$
begin
  if public.taskflow_take_client_submission_slot('waitlist',repeat('a',64)) is distinct from true
  then raise exception 'Final available slot rejected'; end if;
  if public.taskflow_take_client_submission_slot('contact',repeat('b',64)) is distinct from false
  then raise exception 'Capacity ceiling bypassed'; end if;
  if public.taskflow_take_client_submission_slot('waitlist',repeat('a',64)) is distinct from true
  then raise exception 'Existing client rejected at capacity'; end if;
  if (select count(*) from taskflow_private.client_submission_limits) <> 50000
  then raise exception 'Unexpected capacity count'; end if;
  raise notice 'PASS: 50000-row RPC ceiling and existing-client admission';
end;
$$;
reset role;
do $$
begin
  if taskflow_private.prune_client_submission_limits() <> 1
  then raise exception 'Expected exactly one expired counter removed'; end if;
  if (select count(*) from taskflow_private.client_submission_limits) <> 49999
  then raise exception 'Cleanup removed unexpected records'; end if;
  raise notice 'PASS: Expired counter removed and fresh counters preserved';
end;
$$;
set local role service_role;
do $$
begin
  if public.taskflow_take_client_submission_slot('contact',repeat('b',64)) is distinct from true
  then raise exception 'Capacity not restored after cleanup'; end if;
  raise notice 'PASS: Admission restored after cleanup';
end;
$$;
rollback;

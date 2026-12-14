-- Execute only against the disposable local database after the review SQL.
-- All test changes roll back, including the seeded expired window.
begin;
do $$
begin
  if exists (
    select 1 from (values ('anon'), ('authenticated')) as roles(role_name)
    where has_schema_privilege(role_name, 'taskflow_private', 'USAGE')
       or has_table_privilege(role_name, 'taskflow_private.client_submission_limits', 'SELECT,INSERT,UPDATE,DELETE')
       or has_function_privilege(role_name, 'public.taskflow_take_client_submission_slot(text,text)', 'EXECUTE')
  ) then raise exception 'Unexpected public privilege'; end if;
  if not has_function_privilege('service_role', 'public.taskflow_take_client_submission_slot(text,text)', 'EXECUTE')
  then raise exception 'Missing service-role RPC permission'; end if;
end;
$$;

set local role service_role;
do $$
declare
  a text := repeat('a',64);
  b text := repeat('b',64);
  i integer;
begin
  for i in 1..3 loop
    if public.taskflow_take_client_submission_slot('waitlist',a) is distinct from true
    then raise exception 'Waitlist allowed slot % failed',i; end if;
  end loop;
  if public.taskflow_take_client_submission_slot('waitlist',a) is distinct from false
  then raise exception 'Waitlist quota not enforced'; end if;
  for i in 1..2 loop
    if public.taskflow_take_client_submission_slot('contact',a) is distinct from true
    then raise exception 'Contact allowed slot % failed',i; end if;
  end loop;
  if public.taskflow_take_client_submission_slot('contact',a) is distinct from false
  then raise exception 'Contact quota not enforced'; end if;
  if public.taskflow_take_client_submission_slot('waitlist',b) is distinct from true
  then raise exception 'Independent client rejected'; end if;
  if public.taskflow_take_client_submission_slot('invalid',a) is distinct from false
     or public.taskflow_take_client_submission_slot('waitlist','invalid') is distinct from false
     or public.taskflow_take_client_submission_slot('waitlist',null) is distinct from false
  then raise exception 'Invalid input accepted'; end if;
  update taskflow_private.client_submission_limits
  set window_start = date_trunc('minute',clock_timestamp()) - interval '1 minute'
  where endpoint='waitlist' and client_hash=a;
  if public.taskflow_take_client_submission_slot('waitlist',a) is distinct from true
  then raise exception 'Window reset failed'; end if;
  if not exists (select 1 from taskflow_private.client_submission_limits
     where endpoint='waitlist' and client_hash=a and hits=1)
  then raise exception 'Counter did not reset'; end if;
  raise notice 'PASS: permissions, quotas, client isolation, invalid input and window reset';
end;
$$;
rollback;

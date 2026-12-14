-- Local-only test; all synthetic rows are rolled back.
begin;
do $$
declare
  v_role text;
  v_priv text;
begin
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'taskflow_private' and c.relname = 'turnstile_redemptions'
      and c.relrowsecurity
  ) then raise exception 'RLS not enabled'; end if;
  if not exists (
    select 1 from pg_proc
    where oid = 'public.taskflow_redeem_turnstile_token(text)'::regprocedure
      and not prosecdef and 'search_path=""' = any(proconfig)
  ) then raise exception 'Unexpected function security configuration'; end if;
  foreach v_role in array array['anon','authenticated'] loop
    if has_schema_privilege(v_role, 'taskflow_private', 'USAGE')
       or has_function_privilege(v_role, 'public.taskflow_redeem_turnstile_token(text)', 'EXECUTE')
    then raise exception 'Unexpected access for %', v_role; end if;
    foreach v_priv in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
      if has_table_privilege(v_role, 'taskflow_private.turnstile_redemptions', v_priv)
      then raise exception 'Unexpected % for %', v_priv, v_role; end if;
    end loop;
  end loop;
  if not has_schema_privilege('service_role', 'taskflow_private', 'USAGE')
     or not has_function_privilege('service_role', 'public.taskflow_redeem_turnstile_token(text)', 'EXECUTE')
     or not has_table_privilege('service_role', 'taskflow_private.turnstile_redemptions', 'SELECT')
     or not has_table_privilege('service_role', 'taskflow_private.turnstile_redemptions', 'INSERT')
  then raise exception 'Missing service_role grants'; end if;
  foreach v_priv in array array['UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
    if has_table_privilege('service_role', 'taskflow_private.turnstile_redemptions', v_priv)
    then raise exception 'Unexpected service_role %', v_priv; end if;
  end loop;
  if exists (select 1 from taskflow_private.turnstile_redemptions)
  then raise exception 'Expected empty isolated redemption ledger'; end if;
  raise notice 'PASS: RLS, invoker function, empty search path and effective grants';
end $$;

set local role service_role;
do $$
declare
  v_first timestamptz;
  v_expiry timestamptz;
  v_input text;
begin
  foreach v_input in array array[null::text, '', repeat('a',63), repeat('a',65), repeat('A',64), repeat('g',64)] loop
    if public.taskflow_redeem_turnstile_token(v_input) is distinct from 'invalid'
    then raise exception 'Invalid fingerprint accepted'; end if;
  end loop;
  raise notice 'PASS: six invalid inputs rejected';
  if public.taskflow_redeem_turnstile_token(repeat('a',64)) is distinct from 'redeemed'
  then raise exception 'First redemption failed'; end if;
  select redeemed_at, expires_at into strict v_first, v_expiry
  from taskflow_private.turnstile_redemptions where token_hash = repeat('a',64);
  if v_expiry - v_first <> interval '10 minutes' or v_first > clock_timestamp()
  then raise exception 'Wrong timestamps'; end if;
  if public.taskflow_redeem_turnstile_token(repeat('a',64)) is distinct from 'duplicate'
  then raise exception 'Duplicate accepted'; end if;
  if not exists (select 1 from taskflow_private.turnstile_redemptions
    where token_hash = repeat('a',64) and redeemed_at = v_first and expires_at = v_expiry)
  then raise exception 'Duplicate modified timestamps'; end if;
  if public.taskflow_redeem_turnstile_token(repeat('b',64)) is distinct from 'redeemed'
  then raise exception 'Distinct fingerprint rejected'; end if;
  if (select count(*) from taskflow_private.turnstile_redemptions) <> 2
  then raise exception 'Unexpected ledger cardinality'; end if;
  raise notice 'PASS: first redemption, duplicate rejection, unchanged timestamps and distinct redemption';
  begin
    insert into taskflow_private.turnstile_redemptions values
      (repeat('c',64), now(), now() + interval '1 minute');
    raise exception 'Invalid retention accepted';
  exception when check_violation then
    raise notice 'PASS: retention constraint';
  end;
  begin
    insert into taskflow_private.turnstile_redemptions values
      (repeat('a',64), now(), now() + interval '10 minutes');
    raise exception 'Duplicate direct insert accepted';
  exception when unique_violation then
    raise notice 'PASS: unique constraint';
  end;
end $$;
reset role;
set local role anon;
do $$
begin
  begin
    perform public.taskflow_redeem_turnstile_token(repeat('d',64));
    raise exception 'Anonymous RPC executed';
  exception when insufficient_privilege then
    raise notice 'PASS: anonymous RPC denied';
  end;
end $$;
reset role;
set local role authenticated;
do $$
begin
  begin
    perform public.taskflow_redeem_turnstile_token(repeat('d',64));
    raise exception 'Authenticated RPC executed';
  exception when insufficient_privilege then
    raise notice 'PASS: authenticated RPC denied';
  end;
end $$;
reset role;
rollback;
select count(*) as remaining_redemptions from taskflow_private.turnstile_redemptions;

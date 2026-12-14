-- Consolidated migration candidate; requires prior TaskFlow migrations and pg_cron.
-- Apply as postgres in the configured Cron database. No lead data changes.
-- Capacity covers cooperating RPC writers, not direct privileged inserts.

create table taskflow_private.turnstile_redemptions (
  token_hash text primary key check (
    char_length(token_hash) = 64 and token_hash ~ '^[0-9a-f]{64}$'
  ),
  redeemed_at timestamptz not null,
  expires_at timestamptz not null,
  constraint turnstile_redemption_retention check (
    isfinite(redeemed_at) and isfinite(expires_at)
    and expires_at = redeemed_at + interval '10 minutes'
  )
);

alter table taskflow_private.turnstile_redemptions enable row level security;
revoke all on taskflow_private.turnstile_redemptions
  from public, anon, authenticated, service_role;
grant select, insert on taskflow_private.turnstile_redemptions to service_role;

create index turnstile_redemptions_expires_idx
  on taskflow_private.turnstile_redemptions (expires_at);

create function public.taskflow_redeem_turnstile_token(p_token_hash text)
returns text
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_now timestamptz;
  v_rows bigint;
begin
  if p_token_hash is null or char_length(p_token_hash) <> 64
     or p_token_hash !~ '^[0-9a-f]{64}$' then
    return 'invalid';
  end if;
  -- A new snapshot after acquiring the lock is required for the count.
  if current_setting('transaction_isolation') <> 'read committed' then
    return 'unavailable';
  end if;
  perform pg_advisory_xact_lock(741029, 15002);
  if exists (select 1 from taskflow_private.turnstile_redemptions
    where token_hash = p_token_hash) then
    return 'duplicate';
  end if;
  if (select count(*) from taskflow_private.turnstile_redemptions) >= 10000 then
    return 'capacity';
  end if;
  v_now := clock_timestamp();
  insert into taskflow_private.turnstile_redemptions
    (token_hash, redeemed_at, expires_at)
  values (p_token_hash, v_now, v_now + interval '10 minutes')
  on conflict (token_hash) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 1 then return 'redeemed'; end if;
  return 'duplicate';
end;
$$;
revoke all on function public.taskflow_redeem_turnstile_token(text)
  from public, anon, authenticated, service_role;
grant execute on function public.taskflow_redeem_turnstile_token(text) to service_role;

create function taskflow_private.prune_turnstile_redemptions()
returns bigint
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_deleted bigint;
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'Pruning requires read committed isolation';
  end if;
  perform pg_advisory_xact_lock(741029, 15002);
  delete from taskflow_private.turnstile_redemptions
    where expires_at <= clock_timestamp();
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;
revoke all on function taskflow_private.prune_turnstile_redemptions()
  from public, anon, authenticated, service_role;

-- Existing pg_cron installation required. Schedule as postgres, not service_role.
select cron.schedule(
  'taskflow-prune-turnstile-redemptions',
  '*/5 * * * *',
  $job$select taskflow_private.prune_turnstile_redemptions();
  delete from cron.job_run_details
  where jobid = (select jobid from cron.job
    where jobname = 'taskflow-prune-turnstile-redemptions' and username = current_user)
    and end_time < now() - interval '7 days';$job$
);

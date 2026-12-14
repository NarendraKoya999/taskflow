-- Local review candidate. Not an applied or versioned migration.
create table taskflow_private.client_submission_limits (
  endpoint text not null check (endpoint in ('waitlist', 'contact')),
  client_hash text not null check (
    char_length(client_hash) = 64 and client_hash ~ '^[0-9a-f]{64}$'
  ),
  window_start timestamptz not null,
  hits integer not null check (
    (endpoint = 'waitlist' and hits between 1 and 3) or
    (endpoint = 'contact' and hits between 1 and 2)
  ),
  primary key (endpoint, client_hash)
);

alter table taskflow_private.client_submission_limits enable row level security;
revoke all on taskflow_private.client_submission_limits from public, anon, authenticated, service_role;
grant select, insert, update on taskflow_private.client_submission_limits to service_role;

create index client_submission_limits_window_idx
  on taskflow_private.client_submission_limits (window_start);

create function public.taskflow_take_client_submission_slot(
  p_endpoint text, p_client_hash text
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_window timestamptz := date_trunc('minute', clock_timestamp());
  v_limit integer;
  v_hits integer;
begin
  v_limit := case p_endpoint when 'waitlist' then 3 when 'contact' then 2 else null end;
  if v_limit is null or p_client_hash is null
     or char_length(p_client_hash) <> 64
     or p_client_hash !~ '^[0-9a-f]{64}$' then
    return false;
  end if;

  insert into taskflow_private.client_submission_limits as limits
    (endpoint, client_hash, window_start, hits)
  values (p_endpoint, p_client_hash, v_window, 1)
  on conflict (endpoint, client_hash) do update set
    window_start = excluded.window_start,
    hits = case when limits.window_start < excluded.window_start then 1 else limits.hits + 1 end
  where limits.window_start < excluded.window_start
     or (limits.window_start = excluded.window_start and limits.hits < v_limit)
  returning hits into v_hits;

  return coalesce(v_hits <= v_limit, false);
end;
$$;

revoke all on function public.taskflow_take_client_submission_slot(text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.taskflow_take_client_submission_slot(text, text)
  to service_role;

-- Retention index is ready. Scheduling administrator-owned cleanup and
-- bounding new-client cardinality are launch blockers, not enabled here.


-- Local review candidate; apply after client-submission-limits.sql.
-- The RPC capacity guarantee assumes all application writes use this RPC.
-- Direct privileged table maintenance is outside that guarantee.
create extension if not exists pg_cron;

create or replace function public.taskflow_take_client_submission_slot(
  p_endpoint text, p_client_hash text
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_window timestamptz;
  v_limit integer;
  v_hits integer;
begin
  v_limit := case p_endpoint when 'waitlist' then 3 when 'contact' then 2 else null end;
  if v_limit is null or p_client_hash is null
     or char_length(p_client_hash) <> 64
     or p_client_hash !~ '^[0-9a-f]{64}$' then
    return false;
  end if;

  -- All RPC admissions and cleanup serialize on this application-specific key.
  -- Fresh snapshots are required for the cardinality check after acquiring it.
  if current_setting('transaction_isolation') <> 'read committed' then
    return false;
  end if;
  perform pg_advisory_xact_lock(741029, 15001);
  v_window := date_trunc('minute', clock_timestamp());

  if not exists (
    select 1 from taskflow_private.client_submission_limits
    where endpoint = p_endpoint and client_hash = p_client_hash
  ) then
    if (select count(*) from taskflow_private.client_submission_limits) >= 50000 then
      return false;
    end if;
  end if;

  insert into taskflow_private.client_submission_limits as limits
    (endpoint, client_hash, window_start, hits)
  values (p_endpoint, p_client_hash, v_window, 1)
  on conflict (endpoint, client_hash) do update set
    window_start = excluded.window_start,
    hits = case when limits.window_start < excluded.window_start then 1 else limits.hits + 1 end
  where limits.window_start < excluded.window_start
     or (limits.window_start = excluded.window_start and limits.hits < v_limit)
  returning hits into v_hits;

  return coalesce(v_hits <= v_limit, false);
end;
$$;

revoke all on function public.taskflow_take_client_submission_slot(text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.taskflow_take_client_submission_slot(text, text)
  to service_role;

create function taskflow_private.prune_client_submission_limits()
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_deleted bigint;
begin
  perform pg_advisory_xact_lock(741029, 15001);
  delete from taskflow_private.client_submission_limits
  where window_start < clock_timestamp() - interval '24 hours';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;
revoke all on function taskflow_private.prune_client_submission_limits()
  from public, anon, authenticated, service_role;

select cron.schedule(
  'taskflow-prune-client-counters',
  '*/15 * * * *',
  $job$select taskflow_private.prune_client_submission_limits();
  delete from cron.job_run_details
  where jobid = (select jobid from cron.job where jobname = 'taskflow-prune-client-counters' and username = current_user)
    and end_time < now() - interval '7 days';$job$
);

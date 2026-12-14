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

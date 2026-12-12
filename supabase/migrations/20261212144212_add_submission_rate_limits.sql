create schema if not exists taskflow_private;
revoke all on schema taskflow_private from public, anon, authenticated;
grant usage on schema taskflow_private to service_role;
create table taskflow_private.submission_limits (
 endpoint text primary key check (endpoint in ('waitlist','contact')),
 window_start timestamptz not null,
 hits integer not null check (hits > 0)
);
alter table taskflow_private.submission_limits enable row level security;
revoke all on taskflow_private.submission_limits from public, anon, authenticated, service_role;
grant select, insert, update on taskflow_private.submission_limits to service_role;
create function public.taskflow_take_submission_slot(p_endpoint text)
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
 v_limit := case p_endpoint when 'waitlist' then 10 when 'contact' then 5 else null end;
 if v_limit is null then return false; end if;
 insert into taskflow_private.submission_limits as limits(endpoint, window_start, hits)
 values (p_endpoint, v_window, 1)
 on conflict (endpoint) do update set
 window_start = excluded.window_start,
 hits = case when limits.window_start < excluded.window_start then 1 else limits.hits + 1 end
 where limits.window_start < excluded.window_start or
 (limits.window_start = excluded.window_start and limits.hits < v_limit)
 returning hits into v_hits;
 return coalesce(v_hits <= v_limit, false);
end;
$$;
revoke all on function public.taskflow_take_submission_slot(text) from public, anon, authenticated, service_role;
grant execute on function public.taskflow_take_submission_slot(text) to service_role;

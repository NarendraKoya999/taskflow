-- Proposed only. Run as the database owner after policy approval and backup review.
-- The first scheduled run will remove expired submissions from active tables.
begin;
create or replace function taskflow_private.prune_leads()
returns bigint language plpgsql security invoker set search_path = '' as $$
declare
  cutoff timestamptz := now() - interval '30 days';
  removed bigint;
  inquiries bigint;
begin
  delete from public.waitlist_subscribers where created_at < cutoff;
  get diagnostics removed = row_count;
  delete from public.contact_inquiries where created_at < cutoff;
  get diagnostics inquiries = row_count;
  return removed + inquiries;
end;$$;
revoke all on function taskflow_private.prune_leads() from public, anon, authenticated, service_role;
create or replace function taskflow_private.erase_verified_email(address text)
returns bigint language plpgsql security invoker set search_path = '' as $$
declare
  target text := lower(trim(address));
  removed bigint;
  inquiries bigint;
begin
  if target is null or target = '' then raise exception 'verified email required'; end if;
  delete from public.waitlist_subscribers where email = target;
  get diagnostics removed = row_count;
  delete from public.contact_inquiries where lower(trim(email)) = target;
  get diagnostics inquiries = row_count;
  return removed + inquiries;
end;$$;
revoke all on function taskflow_private.erase_verified_email(text) from public, anon, authenticated, service_role;
select cron.schedule('taskflow-prune-leads', '17 2 * * *', 'select taskflow_private.prune_leads()');
commit;

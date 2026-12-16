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
select cron.schedule('taskflow-prune-leads', '17 2 * * *', 'select taskflow_private.prune_leads()');

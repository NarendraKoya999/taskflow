create function public.taskflow_staging_waitlist(p_token_hash text)
returns text language plpgsql security invoker set search_path = '' as $$
declare redemption text;
begin
  redemption := public.taskflow_redeem_turnstile_token(p_token_hash);
  if redemption in ('duplicate','invalid') then return 'invalid'; end if;
  if redemption is distinct from 'redeemed' then return 'unavailable'; end if;
  if not public.taskflow_take_submission_slot('waitlist') then return 'limited'; end if;
  -- One shared synthetic identity for the entire staging fixture.
  if not public.taskflow_take_client_submission_slot('waitlist',encode(sha256(convert_to('taskflow-staging-fixture','UTF8')),'hex')) then return 'limited'; end if;
  insert into public.waitlist_subscribers(email,source,consent_at)
    values ('taskflow-test@example.invalid','staging_test',clock_timestamp())
    on conflict do nothing;
  return 'accepted';
end;
$$;
revoke all on function public.taskflow_staging_waitlist(text) from public,anon,authenticated;
grant execute on function public.taskflow_staging_waitlist(text) to service_role;
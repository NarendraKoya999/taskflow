create function public.taskflow_staging_contact(p_token_hash text)
returns text language plpgsql security invoker set search_path = '' as $$
declare redemption text;
begin
  redemption := public.taskflow_redeem_turnstile_token(p_token_hash);
  if redemption in ('duplicate','invalid') then return 'invalid'; end if;
  if redemption is distinct from 'redeemed' then return 'unavailable'; end if;
  if not public.taskflow_take_submission_slot('contact') then return 'limited'; end if;
  -- One shared synthetic identity for the entire staging fixture.
  if not public.taskflow_take_client_submission_slot('contact',encode(sha256(convert_to('taskflow-staging-fixture','UTF8')),'hex')) then return 'limited'; end if;
  -- A deterministic fixture ID bounds test storage to one inquiry.
  insert into public.contact_inquiries(id,name,email,subject,message)
    values (md5('taskflow-staging-contact-v1')::uuid,'Demo User','taskflow-test@example.invalid','Product inquiry','I would like to know more about TaskFlow.')
    on conflict do nothing;
  return 'accepted';
end;
$$;
revoke all on function public.taskflow_staging_contact(text) from public,anon,authenticated;
grant execute on function public.taskflow_staging_contact(text) to service_role;

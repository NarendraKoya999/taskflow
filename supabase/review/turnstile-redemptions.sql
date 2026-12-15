-- Local review candidate only. Not a versioned migration.
-- Apply in an isolated database with the existing taskflow_private schema.
-- Do not wire to APIs until capacity, cleanup and concurrency checks pass.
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
grant execute on function public.taskflow_redeem_turnstile_token(text)
  to service_role;

-- No cleanup job or capacity cap in this intermediate review candidate.
-- Expired rows still block replay until explicitly pruned in the next step.
-- Only the trusted server may call the RPC after successful Siteverify.

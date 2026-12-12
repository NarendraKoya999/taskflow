create table public.waitlist_subscribers (
 id uuid primary key default gen_random_uuid(),
 email text not null unique check (char_length(email) between 3 and 254 and email = lower(trim(email))),
 source text not null default 'landing_page',
 consent_at timestamptz not null,
 created_at timestamptz not null default now()
);
create table public.contact_inquiries (
 id uuid primary key default gen_random_uuid(),
 name text not null check (char_length(trim(name)) between 2 and 100),
 email text not null check (char_length(email) between 3 and 254),
 subject text not null check (char_length(trim(subject)) between 3 and 150),
 message text not null check (char_length(trim(message)) between 10 and 2000),
 status text not null default 'new' check (status in ('new','reviewed','resolved')),
 created_at timestamptz not null default now()
);
alter table public.waitlist_subscribers enable row level security;
alter table public.contact_inquiries enable row level security;
revoke all on public.waitlist_subscribers, public.contact_inquiries from public, anon, authenticated, service_role;
grant insert on public.waitlist_subscribers, public.contact_inquiries to service_role;

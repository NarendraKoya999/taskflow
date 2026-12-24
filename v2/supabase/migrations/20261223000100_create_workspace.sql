-- V2 isolated project only. Never copy into the V1 lead migration directory.
begin;
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  project_id uuid,
  title text not null check (title = btrim(title) and char_length(title) between 1 and 100),
  status text not null default 'todo' check (status in ('todo','in_progress','done')),
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  due_date date check (due_date is null or isfinite(due_date)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, owner_id) references public.projects(id, owner_id) on delete restrict
);
create index projects_owner_idx on public.projects(owner_id);
create index tasks_owner_status_due_idx on public.tasks(owner_id, status, due_date);
create index tasks_owner_project_idx on public.tasks(owner_id, project_id);

create function public.v2_touch_updated_at() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end;
$$;
revoke all on function public.v2_touch_updated_at() from public, anon, authenticated;
create trigger projects_touch_updated_at before update on public.projects
  for each row execute function public.v2_touch_updated_at();
create trigger tasks_touch_updated_at before update on public.tasks
  for each row execute function public.v2_touch_updated_at();

alter table public.projects enable row level security;
alter table public.tasks enable row level security;
-- Remove default broad grants; owner, IDs and timestamps are never client-updatable.
revoke all on public.projects, public.tasks from public, anon, authenticated;
grant select, delete on public.projects, public.tasks to authenticated;
grant insert (id, name), update (name) on public.projects to authenticated;
grant insert (id, project_id, title, status, priority, due_date),
  update (project_id, title, status, priority, due_date) on public.tasks to authenticated;

create policy projects_read on public.projects for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy projects_create on public.projects for insert to authenticated
  with check ((select auth.uid()) = owner_id);
create policy projects_edit on public.projects for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy projects_remove on public.projects for delete to authenticated
  using ((select auth.uid()) = owner_id);
create policy tasks_read on public.tasks for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy tasks_create on public.tasks for insert to authenticated
  with check ((select auth.uid()) = owner_id);
create policy tasks_edit on public.tasks for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy tasks_remove on public.tasks for delete to authenticated
  using ((select auth.uid()) = owner_id);
commit;

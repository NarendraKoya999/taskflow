-- Local V2 only. Copy into a CLI-generated migration; never V1 or hosted.
-- Keep project deletion restrictive at statement completion, while allowing
-- auth.users deletion to remove both dependent tables atomically.
begin;
alter table public.tasks drop constraint tasks_project_id_owner_id_fkey;
alter table public.tasks add constraint tasks_project_id_owner_id_fkey
  foreign key (project_id, owner_id) references public.projects(id, owner_id)
  on delete no action deferrable initially immediate;
alter table public.tasks drop constraint tasks_owner_id_fkey;
alter table public.tasks add constraint tasks_owner_id_fkey
  foreign key (owner_id) references auth.users(id) on delete cascade;
alter table public.projects drop constraint projects_owner_id_fkey;
alter table public.projects add constraint projects_owner_id_fkey
  foreign key (owner_id) references auth.users(id) on delete cascade;
commit;

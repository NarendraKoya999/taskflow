begin;

revoke all on public.projects, public.tasks
from service_role;

grant select on public.projects, public.tasks
to service_role;

revoke all on function public.v2_touch_updated_at()
from service_role;

commit;

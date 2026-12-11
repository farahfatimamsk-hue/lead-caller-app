-- Every new team member gets the top slice of the queue the moment they sign
-- up, so signing in is the only step they have to take. The range lives in a
-- settings row rather than in the function body, so widening it later is one
-- update instead of a migration.

create table if not exists public.app_settings (
  id                  boolean primary key default true check (id),
  default_queue_start integer not null default 1,
  default_queue_end   integer not null default 50
);

insert into public.app_settings (id, default_queue_start, default_queue_end)
values (true, 1, 50)
on conflict (id) do nothing;

alter table public.app_settings enable row level security;

drop policy if exists app_settings_select on public.app_settings;
create policy app_settings_select on public.app_settings
  for select to authenticated using (true);

drop policy if exists app_settings_write on public.app_settings;
create policy app_settings_write on public.app_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  b public.bootstrap_admins%rowtype;
  s public.app_settings%rowtype;
begin
  select * into b
  from public.bootstrap_admins
  where lower(email) = lower(new.email);

  select * into s from public.app_settings where id;

  insert into public.user_roles (user_id, email, role)
  values (
    new.id,
    new.email,
    case when b.email is not null then 'admin' else 'caller' end
  )
  on conflict (user_id) do nothing;

  insert into public.user_state (user_id, last_queue_no)
  values (new.id, 1)
  on conflict (user_id) do nothing;

  if b.email is not null and b.queue_start is not null then
    -- A bootstrap admin keeps the wider slice named for them.
    insert into public.assignments (user_id, queue_start, queue_end)
    values (new.id, b.queue_start, b.queue_end);
  elsif s.default_queue_start is not null then
    -- Everyone else starts on the released top of the queue.
    insert into public.assignments (user_id, queue_start, queue_end)
    values (new.id, s.default_queue_start, s.default_queue_end);
  end if;

  return new;
end;
$fn$;

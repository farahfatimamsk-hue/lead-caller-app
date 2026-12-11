-- Bootstrap admins
-- ----------------------------------------------------------------------------
-- Problem: user_roles.user_id points at auth.users, so nobody can be made an
-- admin before their account exists. This table holds emails that should become
-- admin the moment they sign up, with the queue slice they get.
--
-- Nothing in the API can read or write this table: RLS is on and no policy is
-- defined, and the grants are revoked. Only the SQL editor and the SECURITY
-- DEFINER trigger below can see it.

create table if not exists public.bootstrap_admins (
  email       text primary key,
  queue_start integer,
  queue_end   integer,
  created_at  timestamptz not null default now()
);

alter table public.bootstrap_admins enable row level security;
revoke all on public.bootstrap_admins from anon, authenticated;

-- Re-create the signup trigger so it consults the table above.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  b public.bootstrap_admins%rowtype;
begin
  select * into b
  from public.bootstrap_admins
  where lower(email) = lower(new.email);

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

  -- Give a bootstrap admin their queue slice straight away, so the app has
  -- something to show on the very first sign-in.
  if b.email is not null and b.queue_start is not null then
    insert into public.assignments (user_id, queue_start, queue_end)
    values (new.id, b.queue_start, b.queue_end);
  end if;

  return new;
end;
$fn$;

-- Safety net: if the account already exists when this file is run, promote it
-- now instead of waiting for a signup that already happened.
insert into public.user_roles (user_id, email, role)
select u.id, u.email, 'admin'
from auth.users u
join public.bootstrap_admins b on lower(b.email) = lower(u.email)
on conflict (user_id) do update set role = 'admin';

insert into public.assignments (user_id, queue_start, queue_end)
select u.id, b.queue_start, b.queue_end
from auth.users u
join public.bootstrap_admins b on lower(b.email) = lower(u.email)
where b.queue_start is not null
  and not exists (
    select 1 from public.assignments a
    where a.user_id = u.id
      and a.queue_start = b.queue_start
      and a.queue_end = b.queue_end
  );

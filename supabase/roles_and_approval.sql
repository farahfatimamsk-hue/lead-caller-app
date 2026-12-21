-- Three roles, per-lead approval, and accounts an admin can switch off.
--
-- Until now there were two roles and the only way to open leads was a batch
-- of the next N. The team is growing, so: managers who can approve work and
-- read the dashboard but cannot touch accounts, approval of named leads, and
-- a way to take someone's access away without deleting their work.

-- ---------------------------------------------------------------- roles ----

alter table public.user_roles
  add column if not exists active boolean not null default true,
  add column if not exists full_name text,
  add column if not exists created_by uuid references auth.users (id),
  add column if not exists created_at timestamptz not null default now();

do $$
begin
  alter table public.user_roles drop constraint if exists user_roles_role_check;
  alter table public.user_roles
    add constraint user_roles_role_check
    check (role in ('admin', 'manager', 'caller'));
end $$;

-- A switched-off account keeps its rows but stops seeing anything. Every
-- policy goes through these, so revoking access is one update.
create or replace function public.is_active()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and active
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = 'admin' and active
  );
$$;

/** Admins and managers both run the floor; only admins touch accounts. */
create or replace function public.can_manage()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role in ('admin', 'manager') and active
  );
$$;

create or replace function public.owns_queue_no(q integer)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.assignments a
    join public.user_roles r on r.user_id = a.user_id
    where a.user_id = auth.uid()
      and r.active
      and q between a.queue_start and a.queue_end
  );
$$;

-- ------------------------------------------------------------- approval ----

alter table public.leads
  add column if not exists released_at timestamptz,
  add column if not exists released_by uuid references auth.users (id);

/** Approve named leads by queue number. Returns how many changed. */
create or replace function public.approve_leads(queue_nos integer[])
returns integer language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  if not public.can_manage() then
    raise exception 'Only an admin or manager can approve leads';
  end if;

  update public.leads
     set released = true, released_at = now(), released_by = auth.uid()
   where callable
     and not released
     and queue_no = any(queue_nos);

  get diagnostics n = row_count;
  return n;
end $$;

/** Take approval back. Callers stop seeing those leads at once. */
create or replace function public.unapprove_leads(queue_nos integer[])
returns integer language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  if not public.can_manage() then
    raise exception 'Only an admin or manager can withdraw approval';
  end if;

  update public.leads
     set released = false, released_at = null, released_by = null
   where released
     and queue_no = any(queue_nos);

  get diagnostics n = row_count;
  return n;
end $$;

/** Approve the next n unapproved leads in queue order. */
create or replace function public.release_next_batch(n integer default 50)
returns integer language plpgsql security definer set search_path = public as $$
declare
  changed integer;
begin
  if not public.can_manage() then
    raise exception 'Only an admin or manager can approve leads';
  end if;

  with next_up as (
    select queue_no from public.leads
     where callable and not released
     order by queue_no
     limit greatest(n, 0)
  )
  update public.leads l
     set released = true, released_at = now(), released_by = auth.uid()
    from next_up
   where l.queue_no = next_up.queue_no;

  get diagnostics changed = row_count;
  return changed;
end $$;

-- ------------------------------------------------------------- policies ----

drop policy if exists leads_select on public.leads;
create policy leads_select on public.leads for select to authenticated
  using (
    public.can_manage()
    or (callable and released and public.owns_queue_no(queue_no))
  );

drop policy if exists user_roles_select on public.user_roles;
create policy user_roles_select on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.can_manage());

drop policy if exists assignments_select on public.assignments;
create policy assignments_select on public.assignments for select to authenticated
  using (user_id = auth.uid() or public.can_manage());

drop policy if exists responses_select on public.responses;
create policy responses_select on public.responses for select to authenticated
  using (user_id = auth.uid() or public.can_manage());

drop policy if exists responses_insert on public.responses;
create policy responses_insert on public.responses for insert to authenticated
  with check (user_id = auth.uid() and public.is_active());

drop policy if exists app_settings_select on public.app_settings;
create policy app_settings_select on public.app_settings for select to authenticated
  using (true);

drop policy if exists app_settings_write on public.app_settings;
create policy app_settings_write on public.app_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ------------------------------------------------- no more self-signup ----

-- Supabase's own setting is what actually closes the door; this is the second
-- lock. An account that appears without an admin behind it gets the caller
-- role and no leads at all, so it is useless until an admin grants access.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  b public.bootstrap_admins%rowtype;
begin
  select * into b from public.bootstrap_admins where lower(email) = lower(new.email);

  insert into public.user_roles (user_id, email, role, active)
  values (
    new.id,
    new.email,
    case when b.email is not null then 'admin' else 'caller' end,
    b.email is not null
  )
  on conflict (user_id) do nothing;

  insert into public.user_state (user_id, last_queue_no)
  values (new.id, 1)
  on conflict (user_id) do nothing;

  if b.email is not null and b.queue_start is not null then
    insert into public.assignments (user_id, queue_start, queue_end)
    values (new.id, b.queue_start, b.queue_end);
  end if;

  return new;
end $$;

-- ------------------------------------------------------------ dashboard ----

drop view if exists public.admin_stats;
create view public.admin_stats with (security_invoker = true) as
select
  (select count(*) from public.leads where callable)                        as total_callable,
  (select count(*) from public.leads where callable and released)           as total_released,
  (select count(*) from public.leads where callable and not released)       as total_locked,
  (select count(*) from public.leads where not callable)                    as total_excluded,
  (select count(*) from public.leads where image_url is not null)           as total_with_image,
  (select count(*) from public.leads where voice_path is not null)          as total_with_voice,
  (select count(*) from public.responses where action = 'done')             as total_done,
  (select count(*) from public.responses where action = 'skipped')          as total_skipped,
  (select count(*) from public.responses where status = 'Interested')      as total_interested,
  (select count(*) from public.responses where status = 'Meeting booked')  as total_meetings,
  (select count(*) from public.user_roles where active)                     as team_active,
  (select count(*) from public.user_roles where not active)                 as team_disabled;

/** Per-person progress for the dashboard. Managers and admins only. */
create or replace function public.team_progress()
returns table (
  user_id uuid,
  email text,
  full_name text,
  role text,
  active boolean,
  queue_start integer,
  queue_end integer,
  assigned integer,
  done integer,
  skipped integer,
  interested integer,
  meetings integer,
  last_activity timestamptz
) language sql stable security definer set search_path = public as $$
  select
    r.user_id,
    r.email,
    r.full_name,
    r.role,
    r.active,
    a.queue_start,
    a.queue_end,
    coalesce((
      select count(*)::integer from public.leads l
       where l.callable and l.released
         and l.queue_no between a.queue_start and a.queue_end
    ), 0),
    coalesce((select count(*)::integer from public.responses p
               where p.user_id = r.user_id and p.action = 'done'), 0),
    coalesce((select count(*)::integer from public.responses p
               where p.user_id = r.user_id and p.action = 'skipped'), 0),
    coalesce((select count(*)::integer from public.responses p
               where p.user_id = r.user_id and p.status = 'Interested'), 0),
    coalesce((select count(*)::integer from public.responses p
               where p.user_id = r.user_id and p.status = 'Meeting booked'), 0),
    (select max(p.created_at) from public.responses p where p.user_id = r.user_id)
  from public.user_roles r
  left join public.assignments a on a.user_id = r.user_id
  where public.can_manage()
  order by r.role, r.email;
$$;

revoke all on function public.team_progress() from anon;

-- ----------------------------------------------- remove shadowed policies ----
-- The earlier schema's policies were still in place beside the new ones.
-- Postgres ORs permissive policies together, so the old responses_insert_own
-- (user_id = auth.uid(), with no active check) let a switched-off account go
-- on logging calls. Dropping the ones the new policies replace.
drop policy if exists responses_insert_own on public.responses;
drop policy if exists roles_select_own on public.user_roles;

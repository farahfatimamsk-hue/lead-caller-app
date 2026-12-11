-- ============================================================================
-- Lead Profile Calling App - Supabase schema
-- Paste this whole file into the Supabase SQL editor and run it once.
-- Safe to re-run: every object is created with IF NOT EXISTS / OR REPLACE.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TABLES
-- ----------------------------------------------------------------------------

create table if not exists public.leads (
  id              uuid primary key default gen_random_uuid(),
  profile_no      integer,
  lead_id         text not null unique,
  queue_no        integer unique,          -- 1..N over callable leads only
  callable        boolean not null default true,
  business_name   text not null,
  city            text,
  division        text,
  tier            text,
  score           integer,
  owner_name      text,
  owner_role      text,
  phone           text,
  email           text,
  website         text,
  rating          numeric(2,1),
  reviews_count   integer,
  social_summary  text,
  key_insight     text,
  business_snapshot text,
  weakness_short  text,
  recommended_service text,
  pitch_short     text,
  call_opener     text,
  voice_script    text,
  warning         text,
  outreach_channel text,
  voice_audio_url text,
  created_at      timestamptz not null default now()
);

create index if not exists leads_queue_no_idx on public.leads (queue_no)
  where callable;
create index if not exists leads_tier_idx on public.leads (tier);

-- Who is an admin. One row per signed-up user.
create table if not exists public.user_roles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text,
  role       text not null default 'caller'
             check (role in ('caller', 'admin')),
  created_at timestamptz not null default now()
);

-- Which slice of the queue a caller owns, so two people never call one lead.
create table if not exists public.assignments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  queue_start integer not null,
  queue_end   integer not null,
  created_at  timestamptz not null default now(),
  check (queue_end >= queue_start)
);

create index if not exists assignments_user_idx on public.assignments (user_id);

-- One row per call outcome.
create table if not exists public.responses (
  id         uuid primary key default gen_random_uuid(),
  lead_id    text not null references public.leads (lead_id) on delete cascade,
  profile_no integer,
  queue_no   integer,
  user_id    uuid not null references auth.users (id) on delete cascade,
  action     text not null check (action in ('done', 'skip')),
  status     text,
  note       text,
  created_at timestamptz not null default now()
);

create index if not exists responses_user_idx on public.responses (user_id);
create index if not exists responses_lead_idx on public.responses (lead_id);

-- Where each caller left off, so a refresh returns to the same profile.
create table if not exists public.user_state (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  last_queue_no integer not null default 1,
  updated_at    timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. HELPERS
--    SECURITY DEFINER so the policies below can read user_roles / assignments
--    without triggering their own RLS (which would recurse).
-- ----------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.owns_queue_no(q integer)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select q is not null and exists (
    select 1 from public.assignments a
    where a.user_id = auth.uid()
      and q between a.queue_start and a.queue_end
  );
$$;

-- Give every new signup a 'caller' role row automatically.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_roles (user_id, email, role)
  values (new.id, new.email, 'caller')
  on conflict (user_id) do nothing;

  insert into public.user_state (user_id, last_queue_no)
  values (new.id, 1)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY
--    Nothing is readable without a logged-in user. There is no public access.
-- ----------------------------------------------------------------------------

alter table public.leads       enable row level security;
alter table public.user_roles  enable row level security;
alter table public.assignments enable row level security;
alter table public.responses   enable row level security;
alter table public.user_state  enable row level security;

-- leads ----------------------------------------------------------------------
drop policy if exists leads_select on public.leads;
create policy leads_select on public.leads
  for select to authenticated
  using (
    public.is_admin()
    or (callable and public.owns_queue_no(queue_no))
  );

-- Only the import script (service role / direct SQL) writes leads.
drop policy if exists leads_admin_write on public.leads;
create policy leads_admin_write on public.leads
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- user_roles -----------------------------------------------------------------
drop policy if exists roles_select_own on public.user_roles;
create policy roles_select_own on public.user_roles
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists roles_admin_write on public.user_roles;
create policy roles_admin_write on public.user_roles
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- assignments ----------------------------------------------------------------
drop policy if exists assignments_select on public.assignments;
create policy assignments_select on public.assignments
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists assignments_admin_write on public.assignments;
create policy assignments_admin_write on public.assignments
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- responses ------------------------------------------------------------------
drop policy if exists responses_select on public.responses;
create policy responses_select on public.responses
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists responses_insert_own on public.responses;
create policy responses_insert_own on public.responses
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and (public.is_admin() or public.owns_queue_no(queue_no))
  );

drop policy if exists responses_update_own on public.responses;
create policy responses_update_own on public.responses
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- user_state -----------------------------------------------------------------
drop policy if exists state_select_own on public.user_state;
create policy state_select_own on public.user_state
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists state_upsert_own on public.user_state;
create policy state_upsert_own on public.user_state
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 4. ADMIN DASHBOARD VIEW
-- ----------------------------------------------------------------------------

create or replace view public.admin_stats
with (security_invoker = true) as
select
  (select count(*) from public.leads where callable)                      as total_callable,
  (select count(*) from public.leads where not callable)                  as total_excluded,
  (select count(distinct lead_id) from public.responses where action = 'done') as done_count,
  (select count(distinct lead_id) from public.responses where action = 'skip') as skip_count,
  (select count(*) from public.responses where status = 'Interested')     as interested,
  (select count(*) from public.responses where status = 'Meeting booked') as meeting_booked;

-- ----------------------------------------------------------------------------
-- 5. AFTER YOU CREATE YOUR LOGIN - run these two, replacing the email
-- ----------------------------------------------------------------------------
--
--   update public.user_roles set role = 'admin'
--   where email = 'you@yourcompany.com';
--
--   insert into public.assignments (user_id, queue_start, queue_end)
--   select user_id, 1, 250 from public.user_roles
--   where email = 'you@yourcompany.com';
--

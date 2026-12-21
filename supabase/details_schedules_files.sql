-- One JSON column for a lead's write-up, plus the back-and-forth between a
-- caller and an admin: what needs doing on a lead, and the files that answer
-- it.

-- --------------------------------------------------------- lead details ----

alter table public.leads
  add column if not exists details jsonb not null default '[]'::jsonb;

-- The page now reads leads.details. These held the same text in fixed boxes;
-- the full research is kept in master-backup/ on the operator's machine.
alter table public.leads
  drop column if exists social_summary,
  drop column if exists key_insight,
  drop column if exists business_snapshot,
  drop column if exists weakness_short,
  drop column if exists recommended_service,
  drop column if exists pitch_short,
  drop column if exists call_opener,
  drop column if exists voice_script,
  drop column if exists warning,
  drop column if exists outreach_channel,
  drop column if exists division;

-- ------------------------------------------------------------ schedules ----

create table if not exists public.schedules (
  id           uuid primary key default gen_random_uuid(),
  lead_id      text not null,
  queue_no     integer not null,
  kind         text not null check (kind in ('reminder', 'call_again', 'plan', 'meeting', 'other')),
  due_at       timestamptz not null,
  note         text,
  status       text not null default 'open' check (status in ('open', 'done', 'cancelled')),
  created_by   uuid not null references auth.users (id) on delete cascade,
  created_at   timestamptz not null default now(),
  -- Null until an admin has looked; that is what the unread count counts.
  seen_at      timestamptz,
  completed_at timestamptz,
  completed_by uuid references auth.users (id)
);

create index if not exists schedules_lead_idx on public.schedules (lead_id);
create index if not exists schedules_open_idx on public.schedules (due_at) where status = 'open';

alter table public.schedules enable row level security;

drop policy if exists schedules_select on public.schedules;
create policy schedules_select on public.schedules for select to authenticated
  using (public.can_manage() or (created_by = auth.uid() and public.is_active()));

drop policy if exists schedules_insert on public.schedules;
create policy schedules_insert on public.schedules for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.is_active()
    and (public.can_manage() or public.owns_queue_no(queue_no))
  );

drop policy if exists schedules_update on public.schedules;
create policy schedules_update on public.schedules for update to authenticated
  using (public.can_manage() or (created_by = auth.uid() and public.is_active()))
  with check (public.can_manage() or created_by = auth.uid());

drop policy if exists schedules_delete on public.schedules;
create policy schedules_delete on public.schedules for delete to authenticated
  using (public.can_manage());

-- ---------------------------------------------------------- lead files ----

-- What an admin sends back: a plan, a price sheet, a portfolio. The caller
-- picks it up inside the lead they asked about.
create table if not exists public.lead_files (
  id           uuid primary key default gen_random_uuid(),
  lead_id      text not null,
  queue_no     integer not null,
  schedule_id  uuid references public.schedules (id) on delete set null,
  storage_path text not null unique,
  filename     text not null,
  content_type text,
  size_bytes   bigint,
  label        text,
  uploaded_by  uuid not null references auth.users (id) on delete cascade,
  created_at   timestamptz not null default now()
);

create index if not exists lead_files_lead_idx on public.lead_files (lead_id);

alter table public.lead_files enable row level security;

drop policy if exists lead_files_select on public.lead_files;
create policy lead_files_select on public.lead_files for select to authenticated
  using (public.can_manage() or (public.is_active() and public.owns_queue_no(queue_no)));

drop policy if exists lead_files_write on public.lead_files;
create policy lead_files_write on public.lead_files for all to authenticated
  using (public.can_manage()) with check (public.can_manage());

-- ------------------------------------------------------- what is waiting ----

/** Open schedules an admin has not looked at yet. */
create or replace function public.pending_schedule_count()
returns integer language sql stable security definer set search_path = public as $$
  select case
    when public.can_manage()
      then (select count(*)::integer from public.schedules where status = 'open' and seen_at is null)
    else 0
  end;
$$;

/** Mark every open schedule as seen. Called when the admin opens the list. */
create or replace function public.mark_schedules_seen()
returns integer language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  if not public.can_manage() then
    return 0;
  end if;
  update public.schedules set seen_at = now() where seen_at is null;
  get diagnostics n = row_count;
  return n;
end $$;

/**
 * Schedules with the lead and the person attached, so the admin list needs
 * one call. Joining in SQL also keeps it behind can_manage().
 */
create or replace function public.schedules_detailed()
returns table (
  id uuid,
  lead_id text,
  queue_no integer,
  business_name text,
  owner_name text,
  phone text,
  kind text,
  due_at timestamptz,
  note text,
  status text,
  created_at timestamptz,
  seen_at timestamptz,
  created_by uuid,
  created_by_email text,
  created_by_name text,
  file_count integer
) language sql stable security definer set search_path = public as $$
  select
    s.id, s.lead_id, s.queue_no,
    l.business_name, l.owner_name, l.phone,
    s.kind, s.due_at, s.note, s.status, s.created_at, s.seen_at,
    s.created_by, r.email, r.full_name,
    (select count(*)::integer from public.lead_files f where f.schedule_id = s.id)
  from public.schedules s
  left join public.leads l on l.lead_id = s.lead_id
  left join public.user_roles r on r.user_id = s.created_by
  where public.can_manage() or s.created_by = auth.uid()
  order by s.status, s.due_at;
$$;

/**
 * Everything an admin needs to review the calling: each lead that got a
 * response, with the responses and any schedules on it. Returned as one JSON
 * document so it can be exported and read elsewhere.
 */
create or replace function public.export_called_leads()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.can_manage() then coalesce(
    (
      select jsonb_agg(entry order by entry->'lead'->>'queue_no')
      from (
        select jsonb_build_object(
          'lead', jsonb_build_object(
            'queue_no', l.queue_no,
            'lead_id', l.lead_id,
            'business_name', l.business_name,
            'city', l.city,
            'owner_name', l.owner_name,
            'phone', l.phone,
            'email', l.email,
            'website', l.website,
            'rating', l.rating,
            'reviews_count', l.reviews_count,
            'tier', l.tier,
            'score', l.score,
            'details', l.details
          ),
          'responses', (
            select coalesce(jsonb_agg(jsonb_build_object(
              'action', p.action,
              'status', p.status,
              'note', p.note,
              'at', p.created_at,
              'by', ur.email
            ) order by p.created_at), '[]'::jsonb)
            from public.responses p
            left join public.user_roles ur on ur.user_id = p.user_id
            where p.lead_id = l.lead_id
          ),
          'schedules', (
            select coalesce(jsonb_agg(jsonb_build_object(
              'kind', s.kind,
              'due_at', s.due_at,
              'note', s.note,
              'status', s.status,
              'by', sr.email
            ) order by s.due_at), '[]'::jsonb)
            from public.schedules s
            left join public.user_roles sr on sr.user_id = s.created_by
            where s.lead_id = l.lead_id
          )
        ) as entry
        from public.leads l
        where exists (select 1 from public.responses p where p.lead_id = l.lead_id)
      ) rows
    ), '[]'::jsonb)
  else '[]'::jsonb end;
$$;

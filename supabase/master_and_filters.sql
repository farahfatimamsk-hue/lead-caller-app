-- ============================================================================
-- Master table, country/title filters, and the promote step between them.
--
-- Two tables, on purpose:
--
--   leads_master  Everything ever scraped, from every country. Rows arrive
--                 here and stay. Re-running a scrape touches only this table,
--                 so a calling run already in progress is never disturbed.
--
--   leads         The calling list. Rows are PROMOTED into it from master by
--                 filter ("UAE owners scoring 7+"). queue_no, released,
--                 responses and schedules all hang off this table, exactly as
--                 they did before.
--
-- The scraper is still changing, so master keeps a fixed set of columns for
-- what every lead has, plus `extra` (jsonb) for whatever a newer scrape
-- starts producing. jsonb rather than a delimited string because business
-- names, addresses and bios are full of commas, pipes and semicolons, and a
-- delimited field loses them on the way in. The importer accepts a delimited
-- line too and converts it.
--
-- Safe to re-run.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Title normalisation
--    owner_role as scraped is free text: "(IRS point of contact, owner
--    unverified) - owner/partner unverified". Useless to filter on. This
--    reduces it to one of a few buckets, and the raw text is kept for display.
-- ----------------------------------------------------------------------------

create or replace function public.normalise_title(raw text)
returns text
language sql
immutable
as $fn$
  select case
    when raw is null or btrim(raw) = ''        then 'unknown'
    when raw ~* '\mfounder|co-?founder'        then 'founder'
    when raw ~* '\mowner|proprietor'           then 'owner'
    when raw ~* '\mpartner'                    then 'partner'
    when raw ~* '\mceo|chief exec'             then 'ceo'
    when raw ~* '\mdirector'                   then 'director'
    when raw ~* '\mmanager|principal'          then 'manager'
    when raw ~* '\mcpa|accountant|attorney'    then 'practitioner'
    else 'other'
  end;
$fn$;

-- ----------------------------------------------------------------------------
-- 2. The master table
-- ----------------------------------------------------------------------------

create table if not exists public.leads_master (
  id             uuid primary key default gen_random_uuid(),
  lead_id        text not null unique,

  -- where it came from
  source         text,
  country        text,
  city           text,

  -- the business
  business_name  text not null,
  website        text,
  phone          text,
  email          text,
  rating         numeric(2,1),
  reviews_count  integer,
  image_url      text,

  -- the person
  owner_name     text,
  owner_role     text,                    -- free text, as scraped
  owner_title    text,                    -- normalised bucket, for filtering

  -- scoring
  score          integer,
  score_reason   text,                    -- one line: why this score
  tier           text,

  -- gates
  division       text,
  warning        text,
  callable       boolean not null default true,

  -- open-ended
  socials        jsonb not null default '{}'::jsonb,
  details        jsonb,
  extra          jsonb not null default '{}'::jsonb,

  imported_at    timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists leads_master_country_idx on public.leads_master (country);
create index if not exists leads_master_title_idx   on public.leads_master (owner_title);
create index if not exists leads_master_score_idx   on public.leads_master (score desc);
create index if not exists leads_master_extra_idx   on public.leads_master using gin (extra);

-- Keep owner_title in step with owner_role without the importer having to
-- think about it.
create or replace function public.leads_master_fill()
returns trigger
language plpgsql
as $fn$
begin
  new.owner_title := public.normalise_title(coalesce(new.owner_role, new.owner_name));
  new.updated_at  := now();
  if upper(coalesce(new.division, '')) like 'F_REJECT%'
     or upper(coalesce(new.warning, '')) like '%HOLD%' then
    new.callable := false;
  end if;
  return new;
end;
$fn$;

drop trigger if exists leads_master_fill_trg on public.leads_master;
create trigger leads_master_fill_trg
  before insert or update on public.leads_master
  for each row execute function public.leads_master_fill();

-- ----------------------------------------------------------------------------
-- 3. New columns on the calling list
-- ----------------------------------------------------------------------------

alter table public.leads add column if not exists country      text;
alter table public.leads add column if not exists owner_title  text;
alter table public.leads add column if not exists score_reason text;
alter table public.leads add column if not exists socials      jsonb not null default '{}'::jsonb;
alter table public.leads add column if not exists master_id    uuid references public.leads_master (id) on delete set null;

create index if not exists leads_country_idx on public.leads (country);
create index if not exists leads_title_idx   on public.leads (owner_title);
create index if not exists leads_score_idx   on public.leads (score desc);

-- ----------------------------------------------------------------------------
-- 4. RLS - master is a back-office table. Callers never touch it.
-- ----------------------------------------------------------------------------

alter table public.leads_master enable row level security;

drop policy if exists master_manage on public.leads_master;
create policy master_manage on public.leads_master
  for all to authenticated
  using (public.can_manage())
  with check (public.can_manage());

-- ----------------------------------------------------------------------------
-- 5. What is in there - drives the filter dropdowns on the admin screen.
--    Returns counts per country and per title for both tables, so the admin
--    sees "UAE: 412 in master, 60 on the calling list" before choosing.
-- ----------------------------------------------------------------------------

create or replace function public.lead_facets()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $fn$
declare
  result jsonb;
begin
  if not public.can_manage() then
    raise exception 'Only a manager or admin can read lead facets';
  end if;

  select jsonb_build_object(
    'master_total',  (select count(*) from public.leads_master where callable),
    'leads_total',   (select count(*) from public.leads where callable),
    'countries', (
      select coalesce(jsonb_agg(x order by x->>'country'), '[]'::jsonb) from (
        select jsonb_build_object(
          'country', coalesce(m.country, 'Unknown'),
          'master',  count(*),
          'promoted', count(*) filter (where exists (
            select 1 from public.leads l where l.lead_id = m.lead_id))
        ) as x
        from public.leads_master m
        where m.callable
        group by coalesce(m.country, 'Unknown')
      ) s
    ),
    'titles', (
      select coalesce(jsonb_agg(x order by x->>'title'), '[]'::jsonb) from (
        select jsonb_build_object(
          'title',  coalesce(m.owner_title, 'unknown'),
          'master', count(*),
          'promoted', count(*) filter (where exists (
            select 1 from public.leads l where l.lead_id = m.lead_id))
        ) as x
        from public.leads_master m
        where m.callable
        group by coalesce(m.owner_title, 'unknown')
      ) s
    ),
    'live_countries', (
      select coalesce(jsonb_agg(x order by x->>'country'), '[]'::jsonb) from (
        select jsonb_build_object(
          'country',  coalesce(l.country, 'Unknown'),
          'total',    count(*),
          'released', count(*) filter (where l.released)
        ) as x
        from public.leads l
        where l.callable
        group by coalesce(l.country, 'Unknown')
      ) s
    )
  ) into result;

  return result;
end;
$fn$;

-- ----------------------------------------------------------------------------
-- 6. Promote: master -> calling list.
--    A null or empty filter array means "no restriction on this field", so
--    passing nothing promotes everything that is not already there.
--    Rows already on the calling list are skipped, never duplicated.
-- ----------------------------------------------------------------------------

create or replace function public.promote_from_master(
  p_countries text[]  default null,
  p_titles    text[]  default null,
  p_min_score integer default null,
  p_limit     integer default 200,
  p_release   boolean default false
)
returns integer
language plpgsql
security definer
set search_path = public
as $fn$
declare
  moved integer;
  start_q integer;
begin
  if not public.can_manage() then
    raise exception 'Only a manager or admin can promote leads';
  end if;

  if p_limit is null or p_limit < 1 or p_limit > 5000 then
    raise exception 'Limit must be between 1 and 5000';
  end if;

  -- queue_no is an identity, not a ranking: it never changes once given, and
  -- the caller's list is ordered by score. New rows simply take the next
  -- numbers up.
  select coalesce(max(queue_no), 0) into start_q from public.leads;

  with picked as (
    select m.*,
           row_number() over (order by m.score desc nulls last, m.lead_id) as rn
    from public.leads_master m
    where m.callable
      and (p_countries is null or cardinality(p_countries) = 0
           or m.country = any (p_countries))
      and (p_titles is null or cardinality(p_titles) = 0
           or m.owner_title = any (p_titles))
      and (p_min_score is null or m.score >= p_min_score)
      and not exists (select 1 from public.leads l where l.lead_id = m.lead_id)
    order by m.score desc nulls last, m.lead_id
    limit p_limit
  )
  insert into public.leads (
    lead_id, queue_no, callable, business_name, city, country,
    tier, score, score_reason, owner_name, owner_role, owner_title,
    phone, email, website, rating, reviews_count, image_url,
    socials, details, released, master_id
  )
  select
    p.lead_id, start_q + p.rn, true, p.business_name, p.city, p.country,
    p.tier, p.score, p.score_reason, p.owner_name, p.owner_role, p.owner_title,
    p.phone, p.email, p.website, p.rating, p.reviews_count, p.image_url,
    -- leads.details and leads.socials are NOT NULL with a default, but an
    -- explicit null in an INSERT ... SELECT goes in as null and trips the
    -- constraint. A freshly scraped lead has no write-up yet, which is the
    -- normal case, so coalesce rather than refuse to promote it.
    coalesce(p.socials, '{}'::jsonb),
    coalesce(p.details, '[]'::jsonb),
    coalesce(p_release, false), p.id
  from picked p;

  get diagnostics moved = row_count;
  return moved;
end;
$fn$;

-- ----------------------------------------------------------------------------
-- 7. Open or close a whole filtered set at once.
--    This is the "UAE ke owners khol do" button.
-- ----------------------------------------------------------------------------

create or replace function public.set_released_by_filter(
  p_countries text[]  default null,
  p_titles    text[]  default null,
  p_min_score integer default null,
  p_released  boolean default true
)
returns integer
language plpgsql
security definer
set search_path = public
as $fn$
declare
  touched integer;
begin
  if not public.can_manage() then
    raise exception 'Only a manager or admin can open or close leads';
  end if;

  update public.leads l
  set released    = p_released,
      released_at = case when p_released then now() else null end,
      released_by = case when p_released then auth.uid() else null end
  where l.callable
    and l.released is distinct from p_released
    and (p_countries is null or cardinality(p_countries) = 0
         or l.country = any (p_countries))
    and (p_titles is null or cardinality(p_titles) = 0
         or l.owner_title = any (p_titles))
    and (p_min_score is null or l.score >= p_min_score);

  get diagnostics touched = row_count;
  return touched;
end;
$fn$;

-- ----------------------------------------------------------------------------
-- 8. Backfill: the 315 San Diego leads already on the calling list belong in
--    master too, or master is not actually the master.
-- ----------------------------------------------------------------------------

insert into public.leads_master (
  lead_id, source, country, city, business_name, website, phone, email,
  rating, reviews_count, image_url, owner_name, owner_role,
  score, tier, callable, details
)
select
  l.lead_id, 'san-diego-2026', 'United States', l.city, l.business_name,
  l.website, l.phone, l.email, l.rating, l.reviews_count, l.image_url,
  l.owner_name, l.owner_role, l.score, l.tier, l.callable, l.details
from public.leads l
on conflict (lead_id) do nothing;

-- Point the existing rows at their master row and fill the new columns.
update public.leads l
set master_id   = m.id,
    country     = coalesce(l.country, m.country),
    owner_title = coalesce(l.owner_title, m.owner_title)
from public.leads_master m
where m.lead_id = l.lead_id
  and (l.master_id is null or l.country is null or l.owner_title is null);

-- ----------------------------------------------------------------------------
-- 9. Grants - same rule as every other function here: signed in only.
-- ----------------------------------------------------------------------------

do $grants$
declare f record;
begin
  for f in
    select p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('lead_facets', 'promote_from_master',
                        'set_released_by_filter', 'normalise_title')
  loop
    execute format('revoke all on function public.%I(%s) from public, anon',
                   f.proname, f.args);
    execute format('grant execute on function public.%I(%s) to authenticated',
                   f.proname, f.args);
  end loop;
end $grants$;

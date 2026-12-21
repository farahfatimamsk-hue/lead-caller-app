-- What the admin dashboard reads.
--
-- One call returns the whole picture: the daily series, the headline numbers,
-- the funnel from a call to a closed deal, and the outcome split. Doing the
-- grouping in SQL keeps it behind can_manage() and saves the browser from
-- pulling every response row.

-- A lead that was called and said yes in some form.
create or replace function public.is_positive(status text)
returns boolean language sql immutable as $$
  select status in ('Interested', 'Meeting booked', 'Follow up later', 'Converted');
$$;

create or replace function public.call_kpis(days integer default 30)
returns jsonb language sql stable security definer set search_path = public as $$
with
  span as (
    select generate_series(
      (current_date - (greatest(days, 1) - 1) * interval '1 day')::date,
      current_date,
      interval '1 day'
    )::date as day
  ),
  -- Only responses inside the window, bucketed by local date.
  windowed as (
    select r.*, (r.created_at at time zone 'UTC')::date as day
    from public.responses r
    where r.created_at >= current_date - (greatest(days, 1) - 1) * interval '1 day'
  ),
  daily as (
    select
      s.day,
      count(w.id) filter (where w.action = 'done')                as calls,
      count(w.id) filter (where public.is_positive(w.status))     as positive,
      count(w.id) filter (where w.action = 'skip')             as skipped
    from span s
    left join windowed w on w.day = s.day
    group by s.day
  ),
  -- The funnel counts leads, not responses: a lead called twice is one lead.
  funnel as (
    select
      count(distinct r.lead_id) filter (where r.action = 'done')          as called,
      count(distinct r.lead_id) filter (where public.is_positive(r.status)) as positive,
      count(distinct r.lead_id) filter (where r.status = 'Meeting booked') as meeting_from_call,
      count(distinct r.lead_id) filter (where r.status = 'Converted')      as converted
    from public.responses r
  ),
  from_schedules as (
    select
      count(distinct lead_id) filter (where kind = 'plan')    as plan,
      count(distinct lead_id) filter (where kind = 'meeting') as meeting
    from public.schedules
  ),
  outcomes as (
    select r.status, count(*)::int as n
    from public.responses r
    where r.status is not null
    group by r.status
  )
select case when public.can_manage() then jsonb_build_object(
  'days', greatest(days, 1),
  'daily', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'day', day, 'calls', calls, 'positive', positive, 'skipped', skipped
    ) order by day), '[]'::jsonb) from daily
  ),
  'today', (
    select jsonb_build_object('calls', calls, 'positive', positive, 'skipped', skipped)
    from daily where day = current_date
  ),
  'totals', (
    select jsonb_build_object(
      'calls',     count(*) filter (where action = 'done'),
      'skipped',   count(*) filter (where action = 'skip'),
      'positive',  count(*) filter (where public.is_positive(status)),
      'lost',      count(*) filter (where status in ('Not interested', 'Wrong number')
                                       or action = 'skip'),
      'no_answer', count(*) filter (where status = 'No answer'),
      'meetings',  count(*) filter (where status = 'Meeting booked'),
      'converted', count(*) filter (where status = 'Converted')
    ) from public.responses
  ),
  'funnel', (
    select jsonb_build_object(
      'called',    f.called,
      'positive',  f.positive,
      'plan',      s.plan,
      'meeting',   greatest(f.meeting_from_call, s.meeting),
      'converted', f.converted
    ) from funnel f, from_schedules s
  ),
  'outcomes', (
    select coalesce(jsonb_agg(jsonb_build_object('status', status, 'n', n) order by n desc), '[]'::jsonb)
    from outcomes
  ),
  'leads', (
    select jsonb_build_object(
      'callable', count(*) filter (where callable),
      'released', count(*) filter (where released),
      'untouched', count(*) filter (
        where released and not exists (
          select 1 from public.responses r where r.lead_id = leads.lead_id
        )
      )
    ) from public.leads
  )
) else '{}'::jsonb end;
$$;

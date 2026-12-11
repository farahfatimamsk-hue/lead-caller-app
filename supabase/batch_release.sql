-- Batch release
-- ----------------------------------------------------------------------------
-- The team works through the queue in batches. Only released leads reach a
-- caller; the rest stay locked until an admin releases the next batch from the
-- Admin screen. queue_no never changes, so a lead keeps its number for good.

alter table public.leads
  add column if not exists released boolean not null default false;

create index if not exists leads_released_idx
  on public.leads (queue_no) where callable and released;

-- Today's batch: the first 100.
update public.leads
set released = true
where callable and queue_no between 1 and 100;

-- Callers only ever see released leads inside their assigned slice.
drop policy if exists leads_select on public.leads;
create policy leads_select on public.leads
  for select to authenticated
  using (
    public.is_admin()
    or (callable and released and public.owns_queue_no(queue_no))
  );

-- Release the next n leads. Admin only; returns how many were released.
create or replace function public.release_next_batch(n integer default 100)
returns integer
language plpgsql
security definer
set search_path = public
as $fn$
declare
  released_count integer;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can release leads';
  end if;

  if n is null or n < 1 or n > 1000 then
    raise exception 'Batch size must be between 1 and 1000';
  end if;

  with next_up as (
    select id
    from public.leads
    where callable and not released
    order by queue_no
    limit n
    for update
  )
  update public.leads l
  set released = true
  from next_up
  where l.id = next_up.id;

  get diagnostics released_count = row_count;
  return released_count;
end;
$fn$;

revoke all on function public.release_next_batch(integer) from public, anon;
grant execute on function public.release_next_batch(integer) to authenticated;

-- Admin screen counters, now aware of batches.
drop view if exists public.admin_stats;
create view public.admin_stats
with (security_invoker = true) as
select
  (select count(*) from public.leads where callable)::int                as total_callable,
  (select count(*) from public.leads where callable and released)::int   as total_released,
  (select count(*) from public.leads where callable and not released)::int as total_locked,
  (select count(*) from public.leads where not callable)::int            as total_excluded,
  (select count(*) from public.responses where action = 'done')::int     as done_count,
  (select count(*) from public.responses where action = 'skip')::int     as skip_count,
  (select count(*) from public.responses where status = 'Interested')::int    as interested,
  (select count(*) from public.responses where status = 'Meeting booked')::int as meeting_booked;

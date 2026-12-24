-- lead_facets() counts only callable rows, because those are the only ones
-- the panel can promote. That is right, but it left the admin with numbers
-- that do not add up: import 1477 and the panel says 1363, with nothing on
-- screen explaining the missing 114.
--
-- So report the held-back count too. F_REJECT and HOLD are the user's own
-- rule -- those leads must never reach the queue -- and this does not change
-- that; it just stops the gate from being silent.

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
    'gated_total',   (select count(*) from public.leads_master where not callable),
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
          'title', coalesce(m.owner_title, 'unknown'),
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
          'country', coalesce(l.country, 'Unknown'),
          'total', count(*),
          'released', count(*) filter (where l.released)
        ) as x
        from public.leads l
        group by coalesce(l.country, 'Unknown')
      ) s
    )
  ) into result;

  return result;
end;
$fn$;

revoke all on function public.lead_facets() from public, anon;
grant execute on function public.lead_facets() to authenticated;

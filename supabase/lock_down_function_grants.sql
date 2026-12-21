-- Take EXECUTE on the SECURITY DEFINER functions away from anyone who is not
-- signed in.
--
-- Nothing was broken without this: every one of these functions checks
-- is_admin() / can_manage() / is_active() / auth.uid() for itself, and every
-- RLS policy on every table targets `authenticated` alone, so a caller with
-- no session already got an empty answer. This is the second lock on the same
-- door: an unauthenticated POST to /rest/v1/rpc/<name> is now refused by
-- Postgres before any function body runs.
--
-- Revoking from `anon` by itself does nothing, because a new function also
-- carries an EXECUTE grant to PUBLIC, and PUBLIC covers anon. That is what
-- happened to team_progress() in roles_and_approval.sql: the revoke is there,
-- but the function stayed reachable. Every revoke here names `public, anon`,
-- the way batch_release.sql already does for release_next_batch().
--
-- handle_new_user() is deliberately left alone. It returns `trigger`, so
-- Postgres refuses to call it directly however the grants read, and it has to
-- stay callable by the trigger on auth.users that creates a new account.

do $$
declare
  f record;
begin
  for f in
    select p.oid,
           p.proname,
           pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
      and p.prorettype <> 'trigger'::regtype   -- leaves handle_new_user()
  loop
    execute format(
      'revoke all on function public.%I(%s) from public, anon',
      f.proname, f.args);
    execute format(
      'grant execute on function public.%I(%s) to authenticated',
      f.proname, f.args);
  end loop;
end $$;

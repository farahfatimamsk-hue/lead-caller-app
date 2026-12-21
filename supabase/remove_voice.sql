-- Takes the voice briefs out.
--
-- The recorded Urdu briefs needed a TTS server that is not available, so the
-- feature is gone rather than left half-working: the columns, the bucket and
-- its policies, and the dashboard tile that counted them. The 41 clips that
-- were made are kept in master-backup/voice-briefs/ on the operator's machine.

-- The view reads voice_path, so it has to be rebuilt before the column goes.
drop view if exists public.admin_stats;

alter table public.leads
  drop column if exists voice_audio_url,
  drop column if exists voice_text_ur,
  drop column if exists voice_path;

create view public.admin_stats
with (security_invoker = true) as
select
  (select count(*) from public.leads where callable) as total_callable,
  (select count(*) from public.leads where callable and released) as total_released,
  (select count(*) from public.leads where callable and not released) as total_locked,
  (select count(*) from public.leads where not callable) as total_excluded,
  (select count(*) from public.leads where image_url is not null) as total_with_image,
  (select count(*) from public.responses where action = 'done') as total_done,
  (select count(*) from public.responses where action = 'skipped') as total_skipped,
  (select count(*) from public.responses where status = 'Interested') as total_interested,
  (select count(*) from public.responses where status = 'Meeting booked') as total_meetings,
  (select count(*) from public.user_roles where active) as team_active,
  (select count(*) from public.user_roles where not active) as team_disabled;

grant select on public.admin_stats to authenticated;

-- The bucket's own policies go with it.
drop policy if exists voice_briefs_read on storage.objects;
drop policy if exists voice_briefs_write on storage.objects;
drop policy if exists voice_briefs_update on storage.objects;
drop policy if exists voice_briefs_delete on storage.objects;

-- The objects and the bucket itself go through the Storage API, which
-- Supabase requires; see scripts/remove-voice-bucket.mjs.

notify pgrst, 'reload schema';

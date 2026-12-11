-- Voice brief storage
-- ----------------------------------------------------------------------------
-- The briefs name business owners and read out their phone numbers, so the
-- bucket is private. The app asks Supabase for a short-lived signed URL at
-- play time; there is no public link to leak.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'voice-briefs',
  'voice-briefs',
  false,
  26214400,                        -- 25 MB a file, far above a 30s mp3
  array['audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/ogg']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Any signed-in team member may listen.
drop policy if exists voice_briefs_read on storage.objects;
create policy voice_briefs_read on storage.objects
  for select to authenticated
  using (bucket_id = 'voice-briefs');

-- Only admins may add or replace a brief.
drop policy if exists voice_briefs_write on storage.objects;
create policy voice_briefs_write on storage.objects
  for insert to authenticated
  with check (bucket_id = 'voice-briefs' and public.is_admin());

drop policy if exists voice_briefs_update on storage.objects;
create policy voice_briefs_update on storage.objects
  for update to authenticated
  using (bucket_id = 'voice-briefs' and public.is_admin())
  with check (bucket_id = 'voice-briefs' and public.is_admin());

drop policy if exists voice_briefs_delete on storage.objects;
create policy voice_briefs_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'voice-briefs' and public.is_admin());

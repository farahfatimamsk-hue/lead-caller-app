-- Private bucket for what an admin sends back on a lead: plans, pricing,
-- portfolio. Nothing here is public; the app hands out short-lived signed
-- URLs, and which files a person can find at all is decided by the RLS on
-- public.lead_files.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'lead-files',
  'lead-files',
  false,
  26214400, -- 25 MB
  array[
    'application/pdf',
    'image/png', 'image/jpeg', 'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain', 'text/csv', 'application/zip'
  ]
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists lead_files_read on storage.objects;
create policy lead_files_read on storage.objects for select to authenticated
  using (bucket_id = 'lead-files' and public.is_active());

drop policy if exists lead_files_upload on storage.objects;
create policy lead_files_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'lead-files' and public.can_manage());

drop policy if exists lead_files_modify on storage.objects;
create policy lead_files_modify on storage.objects for update to authenticated
  using (bucket_id = 'lead-files' and public.can_manage());

drop policy if exists lead_files_remove on storage.objects;
create policy lead_files_remove on storage.objects for delete to authenticated
  using (bucket_id = 'lead-files' and public.can_manage());

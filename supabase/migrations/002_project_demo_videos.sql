-- Add project demonstration video columns to existing projects table (non-destructive)
alter table projects
  add column if not exists demo_video_url text,
  add column if not exists demo_video_type text,
  add column if not exists demo_video_path text;

-- Storage RLS policies for the existing public 'project-videos' bucket
-- Public visitors can watch videos; only authenticated admins (in admins table) can upload, update, or delete.
drop policy if exists "public read project-videos" on storage.objects;
create policy "public read project-videos"
  on storage.objects for select
  using (bucket_id = 'project-videos');

drop policy if exists "admin upload project-videos" on storage.objects;
create policy "admin upload project-videos"
  on storage.objects for insert
  with check (bucket_id = 'project-videos' and is_admin());

drop policy if exists "admin update project-videos" on storage.objects;
create policy "admin update project-videos"
  on storage.objects for update
  using (bucket_id = 'project-videos' and is_admin())
  with check (bucket_id = 'project-videos' and is_admin());

drop policy if exists "admin delete project-videos" on storage.objects;
create policy "admin delete project-videos"
  on storage.objects for delete
  using (bucket_id = 'project-videos' and is_admin());

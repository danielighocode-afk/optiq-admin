-- Pictures inside topic notes (diagrams from imported PDFs).
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run again.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('topic-images', 'topic-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- Everyone can see the pictures (they are public study material). Only admins can add, change or remove them.
drop policy if exists "topic images: admins add" on storage.objects;
create policy "topic images: admins add" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'topic-images' and (select public.is_admin()));

drop policy if exists "topic images: admins change" on storage.objects;
create policy "topic images: admins change" on storage.objects
  for update to authenticated
  using (bucket_id = 'topic-images' and (select public.is_admin()))
  with check (bucket_id = 'topic-images' and (select public.is_admin()));

drop policy if exists "topic images: admins remove" on storage.objects;
create policy "topic images: admins remove" on storage.objects
  for delete to authenticated
  using (bucket_id = 'topic-images' and (select public.is_admin()));

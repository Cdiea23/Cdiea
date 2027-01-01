-- CDIEA portfolio media migration
-- Run this in Supabase Dashboard > SQL Editor > New query.

alter table public.portfolio_items
  add column if not exists gallery_id uuid,
  add column if not exists gallery_cover boolean not null default true,
  add column if not exists video_path text;

-- Video-only records have no image, so image_path must allow NULL.
alter table public.portfolio_items alter column image_path drop not null;

create index if not exists portfolio_items_gallery_id_idx
  on public.portfolio_items (gallery_id);

-- Create a public-read MP4 bucket. Public read is required for browser video playback.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'portfolio-videos',
  'portfolio-videos',
  true,
  524288000,
  array['video/mp4']::text[]
)
on conflict (id) do update set
  public = true,
  file_size_limit = 524288000,
  allowed_mime_types = array['video/mp4']::text[];

-- Only accounts listed in public.admin_users may upload, update or delete MP4 files.
-- The admin_users table must contain the authenticated user's UUID in its id column.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='CDIEA video admin upload') then
    create policy "CDIEA video admin upload"
      on storage.objects for insert to authenticated
      with check (
        bucket_id = 'portfolio-videos'
        and exists (select 1 from public.admin_users au where au.id = auth.uid())
      );
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='CDIEA video admin update') then
    create policy "CDIEA video admin update"
      on storage.objects for update to authenticated
      using (
        bucket_id = 'portfolio-videos'
        and exists (select 1 from public.admin_users au where au.id = auth.uid())
      )
      with check (
        bucket_id = 'portfolio-videos'
        and exists (select 1 from public.admin_users au where au.id = auth.uid())
      );
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='CDIEA video admin delete') then
    create policy "CDIEA video admin delete"
      on storage.objects for delete to authenticated
      using (
        bucket_id = 'portfolio-videos'
        and exists (select 1 from public.admin_users au where au.id = auth.uid())
      );
  end if;
end $$;

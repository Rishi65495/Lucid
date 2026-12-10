-- Reconstructed read-only from supabase_migrations.schema_migrations on 2026-12-11.
-- This migration was applied to the live leafline project earlier but was missing from the repository.

create table if not exists public.reading_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  zoom_percent integer not null default 100 check (zoom_percent between 30 and 500),
  zoom_mode text not null default 'auto-smart' check (zoom_mode in ('auto-smart','fit-width','fit-page','numeric')),
  ambience text not null default 'off' check (ambience in ('off','rain','forest','brown','cafe')),
  ambience_volume numeric not null default 0.7 check (ambience_volume between 0 and 1),
  updated_at timestamptz not null default now()
);

alter table public.reading_settings enable row level security;

drop policy if exists "Users manage own reading settings" on public.reading_settings;
create policy "Users manage own reading settings" on public.reading_settings
for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('leafline-audio','leafline-audio',true,10485760,array['audio/mpeg','audio/ogg','audio/wav','audio/webm','audio/mp4'])
on conflict (id) do update set public=true,file_size_limit=10485760,allowed_mime_types=array['audio/mpeg','audio/ogg','audio/wav','audio/webm','audio/mp4'];

drop policy if exists "Public can read Leafline audio" on storage.objects;
create policy "Public can read Leafline audio" on storage.objects
for select to anon, authenticated
using (bucket_id='leafline-audio');

drop policy if exists "Users upload own Leafline audio" on storage.objects;
create policy "Users upload own Leafline audio" on storage.objects
for insert to authenticated
with check (bucket_id='leafline-audio' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "Users update own Leafline audio" on storage.objects;
create policy "Users update own Leafline audio" on storage.objects
for update to authenticated
using (bucket_id='leafline-audio' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check (bucket_id='leafline-audio' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "Users delete own Leafline audio" on storage.objects;
create policy "Users delete own Leafline audio" on storage.objects
for delete to authenticated
using (bucket_id='leafline-audio' and (storage.foldername(name))[1]=(select auth.uid())::text);

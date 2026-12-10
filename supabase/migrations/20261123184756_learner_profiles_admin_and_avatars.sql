-- Reconstructed read-only from supabase_migrations.schema_migrations on 2026-12-11.
-- This migration was applied to the live leafline project earlier but was missing from the repository.


alter table public.profiles
  add column if not exists avatar_url text;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.lucid_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table private.lucid_admins enable row level security;
revoke all on private.lucid_admins from public, anon, authenticated;

create or replace function public.is_lucid_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.lucid_admins
    where user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_lucid_admin() from public, anon;
grant execute on function public.is_lucid_admin() to authenticated;

insert into private.lucid_admins(user_id)
select id from auth.users
where lower(email) = lower('rgupta65495@gmail.com')
  and email_confirmed_at is not null
on conflict (user_id) do nothing;

update public.profiles
set display_name = coalesce(nullif(display_name,''),'Rishabh Gupta'),
    updated_at = now()
where id = (
  select id from auth.users
  where lower(email) = lower('rgupta65495@gmail.com')
    and email_confirmed_at is not null
  limit 1
);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('learner-avatars','learner-avatars',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Learners upload own avatar" on storage.objects;
create policy "Learners upload own avatar" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'learner-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
drop policy if exists "Learners update own avatar" on storage.objects;
create policy "Learners update own avatar" on storage.objects
for update to authenticated
using (
  bucket_id = 'learner-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'learner-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
drop policy if exists "Learners delete own avatar" on storage.objects;
create policy "Learners delete own avatar" on storage.objects
for delete to authenticated
using (
  bucket_id = 'learner-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

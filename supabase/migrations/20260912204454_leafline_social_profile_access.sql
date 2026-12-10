-- Reconstructed read-only from supabase_migrations.schema_migrations on 2026-12-11.
-- This migration was applied to the live leafline project earlier but was missing from the repository.

drop policy if exists "Authenticated users view profiles" on public.profiles;
create policy "Authenticated users view profiles"
on public.profiles
for select
to authenticated
using (true);

alter table public.follows
  drop constraint if exists follows_no_self_follow;

alter table public.follows
  add constraint follows_no_self_follow check (follower_id <> following_id);

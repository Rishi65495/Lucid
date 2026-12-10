-- Reconstructed read-only from supabase_migrations.schema_migrations on 2026-12-11.
-- This migration was applied to the live leafline project earlier but was missing from the repository.

create index if not exists annotations_user_id_idx on public.annotations(user_id);
create index if not exists books_user_id_idx on public.books(user_id);
create index if not exists follows_following_id_idx on public.follows(following_id);
create index if not exists reading_progress_user_id_idx on public.reading_progress(user_id);
create index if not exists rooms_created_by_idx on public.rooms(created_by);

-- Replace row policies with init-plan friendly predicates and remove redundant permissive SELECT policies.
drop policy if exists "Users manage own annotations" on public.annotations;
create policy "Users manage own annotations" on public.annotations for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage own books" on public.books;
create policy "Users manage own books" on public.books for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage follows" on public.follows;
create policy "Users insert follows" on public.follows for insert to authenticated with check ((select auth.uid()) = follower_id);
create policy "Users update follows" on public.follows for update to authenticated using ((select auth.uid()) = follower_id) with check ((select auth.uid()) = follower_id);
create policy "Users delete follows" on public.follows for delete to authenticated using ((select auth.uid()) = follower_id);

drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
drop policy if exists "Users view own profile" on public.profiles;

drop policy if exists "Users manage own progress" on public.reading_progress;
create policy "Users manage own progress" on public.reading_progress for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Users create rooms" on public.rooms;
create policy "Users create rooms" on public.rooms for insert to authenticated with check ((select auth.uid()) = created_by);
drop policy if exists "Users delete own rooms" on public.rooms;
create policy "Users delete own rooms" on public.rooms for delete to authenticated using ((select auth.uid()) = created_by);
drop policy if exists "Users update own rooms" on public.rooms;
create policy "Users update own rooms" on public.rooms for update to authenticated using ((select auth.uid()) = created_by) with check ((select auth.uid()) = created_by);

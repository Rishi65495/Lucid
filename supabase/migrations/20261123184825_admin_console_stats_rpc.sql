-- Reconstructed read-only from supabase_migrations.schema_migrations on 2026-12-11.
-- This migration was applied to the live leafline project earlier but was missing from the repository.


create or replace function public.get_lucid_admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not exists (
    select 1 from private.lucid_admins
    where user_id = (select auth.uid())
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'learners', (select count(*) from auth.users),
    'resources', (select count(*) from public.lucid_resources),
    'quizzes', (select count(*) from public.quizzes),
    'quiz_attempts', (select count(*) from public.quiz_attempts),
    'learning_events', (select count(*) from public.learning_events)
  ) into result;
  return result;
end;
$$;
revoke all on function public.get_lucid_admin_stats() from public, anon;
grant execute on function public.get_lucid_admin_stats() to authenticated;

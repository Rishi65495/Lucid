-- Reconstructed read-only from supabase_migrations.schema_migrations on 2026-12-11.
-- This migration was applied to the live leafline project earlier but was missing from the repository.

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname='public' and tablename='rooms'
  ) then
    alter publication supabase_realtime add table public.rooms;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname='public' and tablename='follows'
  ) then
    alter publication supabase_realtime add table public.follows;
  end if;
end $$;

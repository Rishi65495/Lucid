-- Reconstructed read-only from supabase_migrations.schema_migrations on 2026-12-11.
-- This migration was applied to the live leafline project earlier but was missing from the repository.

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

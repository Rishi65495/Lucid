-- 20261211100200_revoke_trigger_function_execute.sql
-- Hardening (Supabase security advisor): trigger-only SECURITY DEFINER functions should not be callable
-- through /rest/v1/rpc. Triggers keep firing: Postgres does not check EXECUTE when a trigger fires.
-- Idempotent.
begin;
revoke execute on function public.lucid_mirror_xp_to_profile() from public, anon, authenticated;
revoke execute on function public.lucid_on_goal_change() from public, anon, authenticated;
revoke execute on function public.lucid_on_item_progress() from public, anon, authenticated;
revoke execute on function public.lucid_on_learning_event() from public, anon, authenticated;
revoke execute on function public.lucid_on_reading_session() from public, anon, authenticated;
revoke execute on function public.lucid_on_resource_added() from public, anon, authenticated;
revoke execute on function public.lucid_on_video_session() from public, anon, authenticated;
revoke execute on function public.lucid_clamp_session() from public, anon, authenticated;
revoke execute on function public.lucid_events_guard() from public, anon, authenticated;
revoke execute on function public.lucid_validate_profile_tz() from public, anon, authenticated;
commit;

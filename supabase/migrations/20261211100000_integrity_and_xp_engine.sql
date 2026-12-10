-- 20261211100000_integrity_and_xp_engine.sql
-- RECONSTRUCTED from the live leafline database state after it was applied on 2026-12-11 (Lucid upgrade).
-- The original file was lost when the build machine restarted; this file is regenerated from pg_catalog
-- (pg_get_functiondef / pg_get_triggerdef / pg_policies / grants) and is idempotent: safe to re-run.
-- One-time data steps that ran on 2026-12-11 (XP import from profiles.xp into user_xp / xp_ledger and the
-- badge catch-up) are NOT repeated here; see the note at the end.
-- Backups taken first: private.backup_20261211_{profiles,user_xp,user_badges,concept_mastery,learning_goals,badges}.
begin;

-- Columns
alter table public.profiles add column if not exists onboarding jsonb default '{}'::jsonb;
alter table public.profiles add column if not exists timezone text default 'Asia/Kolkata'::text;

-- Per-user AI rate limiting
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null,
  kind text not null,
  calls integer not null default 0,
  primary key (user_id, usage_date, kind)
);
alter table public.ai_usage enable row level security;
do $$ begin if not exists (select 1 from pg_constraint where conname='learning_patterns_user_id_pattern_key_key') then alter table public.learning_patterns add constraint learning_patterns_user_id_pattern_key_key UNIQUE (user_id, pattern_key); end if; end $$;

-- Indexes (covering foreign keys and hot paths); idempotent
CREATE INDEX IF NOT EXISTS annotations_user_id_idx ON public.annotations USING btree (user_id);
CREATE INDEX IF NOT EXISTS books_user_id_idx ON public.books USING btree (user_id);
CREATE INDEX IF NOT EXISTS follows_following_id_idx ON public.follows USING btree (following_id);
CREATE INDEX IF NOT EXISTS idx_audio_sessions_catalogue ON public.audio_sessions USING btree (catalogue_id);
CREATE INDEX IF NOT EXISTS idx_audio_sessions_resource ON public.audio_sessions USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_audio_sessions_user ON public.audio_sessions USING btree (user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_catalogue_milestones_catalogue ON public.catalogue_milestones USING btree (catalogue_id, order_index);
CREATE INDEX IF NOT EXISTS idx_catalogue_milestones_quiz ON public.catalogue_milestones USING btree (required_quiz_id);
CREATE INDEX IF NOT EXISTS idx_learning_events_catalogue ON public.learning_events USING btree (catalogue_id);
CREATE INDEX IF NOT EXISTS idx_learning_goals_catalogue ON public.learning_goals USING btree (catalogue_id);
CREATE INDEX IF NOT EXISTS idx_learning_goals_owner_status ON public.learning_goals USING btree (owner_id, status);
CREATE INDEX IF NOT EXISTS idx_learning_goals_resource ON public.learning_goals USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_learning_patterns_dimension ON public.learning_patterns USING btree (user_id, dimension);
CREATE INDEX IF NOT EXISTS idx_lucid_ai_conversations_catalogue ON public.ai_conversations USING btree (catalogue_id);
CREATE INDEX IF NOT EXISTS idx_lucid_ai_conversations_resource ON public.ai_conversations USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_lucid_ai_conversations_user ON public.ai_conversations USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_lucid_ai_messages_conversation ON public.ai_messages USING btree (conversation_id);
CREATE INDEX IF NOT EXISTS idx_lucid_annotations_page ON public.learning_annotations USING btree (resource_page_id);
CREATE INDEX IF NOT EXISTS idx_lucid_annotations_resource ON public.learning_annotations USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_lucid_annotations_user_resource ON public.learning_annotations USING btree (user_id, resource_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lucid_answers_attempt ON public.quiz_answers USING btree (attempt_id);
CREATE INDEX IF NOT EXISTS idx_lucid_answers_question ON public.quiz_answers USING btree (question_id);
CREATE INDEX IF NOT EXISTS idx_lucid_attempts_quiz ON public.quiz_attempts USING btree (quiz_id);
CREATE INDEX IF NOT EXISTS idx_lucid_attempts_user ON public.quiz_attempts USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_lucid_bookmarks_resource ON public.lucid_bookmarks USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_lucid_bookmarks_user ON public.lucid_bookmarks USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_lucid_catalogue_resources_resource ON public.catalogue_resources USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_lucid_catalogues_owner ON public.catalogues USING btree (owner_id);
CREATE INDEX IF NOT EXISTS idx_lucid_concept_mastery_concept ON public.concept_mastery USING btree (concept_id);
CREATE INDEX IF NOT EXISTS idx_lucid_concept_resources_resource ON public.concept_resources USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_lucid_events_resource_time ON public.learning_events USING btree (resource_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_lucid_events_user_time ON public.learning_events USING btree (user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_lucid_goals_catalogue ON public.learning_goals USING btree (catalogue_id);
CREATE INDEX IF NOT EXISTS idx_lucid_goals_owner ON public.learning_goals USING btree (owner_id);
CREATE INDEX IF NOT EXISTS idx_lucid_journeys_catalogue ON public.learning_journeys USING btree (catalogue_id);
CREATE INDEX IF NOT EXISTS idx_lucid_journeys_resource ON public.learning_journeys USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_lucid_levels_user ON public.user_levels USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_lucid_mastery_user ON public.concept_mastery USING btree (user_id, mastery);
CREATE INDEX IF NOT EXISTS idx_lucid_notifications_user_time ON public.notifications USING btree (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lucid_patterns_user ON public.learning_patterns USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_lucid_questions_quiz ON public.questions USING btree (quiz_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_lucid_quiz_attempt_idempotency ON public.quiz_attempts USING btree (user_id, quiz_id, ((result ->> 'client_attempt_key'::text))) WHERE ((result ? 'client_attempt_key'::text) AND ((result ->> 'client_attempt_key'::text) IS NOT NULL));
CREATE INDEX IF NOT EXISTS idx_lucid_quiz_attempts_user_completed ON public.quiz_attempts USING btree (user_id, completed_at DESC) WHERE (completed_at IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_lucid_quizzes_catalogue ON public.quizzes USING btree (catalogue_id);
CREATE INDEX IF NOT EXISTS idx_lucid_quizzes_owner ON public.quizzes USING btree (owner_id);
CREATE INDEX IF NOT EXISTS idx_lucid_quizzes_resource ON public.quizzes USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_lucid_reco_user_active ON public.recommendations USING btree (user_id, completed_at, priority DESC);
CREATE INDEX IF NOT EXISTS idx_lucid_recommendations_user ON public.recommendations USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_lucid_resource_pages_resource ON public.resource_pages USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_lucid_resource_sections_resource ON public.resource_sections USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_lucid_resource_videos_resource ON public.resource_videos USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_lucid_resources_owner ON public.lucid_resources USING btree (owner_id);
CREATE INDEX IF NOT EXISTS idx_lucid_room_attempts_user ON public.room_test_attempts USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_lucid_room_discussions_room ON public.room_discussions USING btree (room_id);
CREATE INDEX IF NOT EXISTS idx_lucid_room_events_time ON public.room_events USING btree (room_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_lucid_room_events_user ON public.room_events USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_lucid_room_members_room ON public.room_members USING btree (room_id);
CREATE INDEX IF NOT EXISTS idx_lucid_room_members_user ON public.room_members USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_lucid_room_messages_user ON public.room_discussion_messages USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_lucid_room_sessions_room ON public.room_sessions USING btree (room_id);
CREATE INDEX IF NOT EXISTS idx_lucid_room_tests_room ON public.room_tests USING btree (room_id);
CREATE INDEX IF NOT EXISTS idx_lucid_sessions_catalogue ON public.reading_sessions USING btree (catalogue_id);
CREATE INDEX IF NOT EXISTS idx_lucid_sessions_resource ON public.reading_sessions USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_lucid_sessions_user ON public.reading_sessions USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_lucid_user_badges_user ON public.user_badges USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_lucid_xp_ledger_user ON public.xp_ledger USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_time ON public.notifications USING btree (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_practice_cards_catalogue ON public.practice_cards USING btree (catalogue_id);
CREATE INDEX IF NOT EXISTS idx_practice_cards_due ON public.practice_cards USING btree (user_id, due_at);
CREATE INDEX IF NOT EXISTS idx_practice_cards_resource ON public.practice_cards USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_recommendations_catalogue ON public.recommendations USING btree (catalogue_id);
CREATE INDEX IF NOT EXISTS idx_recommendations_resource ON public.recommendations USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_resource_files_owner_path ON public.resource_files USING btree (storage_path);
CREATE INDEX IF NOT EXISTS idx_resource_item_progress_user ON public.resource_item_progress USING btree (user_id, last_activity_at DESC);
CREATE INDEX IF NOT EXISTS idx_resource_sections_parent ON public.resource_sections USING btree (parent_id);
CREATE INDEX IF NOT EXISTS idx_room_discussion_messages_discussion ON public.room_discussion_messages USING btree (discussion_id);
CREATE INDEX IF NOT EXISTS idx_room_discussions_started_by ON public.room_discussions USING btree (started_by);
CREATE INDEX IF NOT EXISTS idx_room_knowledge_created_by ON public.room_knowledge USING btree (created_by);
CREATE INDEX IF NOT EXISTS idx_room_knowledge_room ON public.room_knowledge USING btree (room_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_room_sessions_started_by ON public.room_sessions USING btree (started_by);
CREATE INDEX IF NOT EXISTS idx_room_shared_resources_added_by ON public.room_shared_resources USING btree (added_by);
CREATE INDEX IF NOT EXISTS idx_room_shared_resources_resource ON public.room_shared_resources USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_room_shared_resources_room ON public.room_shared_resources USING btree (room_id, order_index);
CREATE INDEX IF NOT EXISTS idx_room_tests_created_by ON public.room_tests USING btree (created_by);
CREATE INDEX IF NOT EXISTS idx_room_tests_quiz ON public.room_tests USING btree (quiz_id);
CREATE INDEX IF NOT EXISTS idx_user_badges_badge ON public.user_badges USING btree (badge_id);
CREATE INDEX IF NOT EXISTS idx_video_sessions_catalogue ON public.video_sessions USING btree (catalogue_id);
CREATE INDEX IF NOT EXISTS idx_video_sessions_resource ON public.video_sessions USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_video_sessions_user ON public.video_sessions USING btree (user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_voice_attempts_question ON public.voice_attempts USING btree (question_id);
CREATE INDEX IF NOT EXISTS idx_voice_attempts_resource ON public.voice_attempts USING btree (resource_id);
CREATE INDEX IF NOT EXISTS idx_voice_attempts_user ON public.voice_attempts USING btree (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS reading_progress_user_id_idx ON public.reading_progress USING btree (user_id);
CREATE INDEX IF NOT EXISTS rooms_created_by_idx ON public.rooms USING btree (created_by);
CREATE UNIQUE INDEX IF NOT EXISTS ux_lucid_xp_source ON public.xp_ledger USING btree (user_id, event_type, COALESCE(source_id, ''::text));

-- XP engine, events, streaks, quiz scoring (server-authoritative)
CREATE OR REPLACE FUNCTION public.apply_xp_event(p_event_type text, p_source_id text DEFAULT NULL::text, p_improvement numeric DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare uid uuid := auth.uid(); v_amount integer; v_total bigint; v_level integer;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  -- Only low-value, self-reportable events may be claimed from the client, with a daily cap.
  if p_event_type not in ('useful_annotation', 'spaced_review_completed') then
    raise exception 'This XP event is awarded by the server automatically';
  end if;
  v_amount := public.lucid_award_xp(uid, p_event_type, public.xp_for_action(p_event_type, p_improvement), p_source_id,
                                    case p_event_type when 'useful_annotation' then 25 else 60 end);
  select xp, level into v_total, v_level from public.user_xp where user_id = uid;
  return jsonb_build_object('xp_awarded', v_amount, 'total_xp', coalesce(v_total, 0), 'level', coalesce(v_level, 1),
                            'title', public.level_title(coalesce(v_level, 1)));
end $function$;
revoke all on function public.apply_xp_event(p_event_type text, p_source_id text, p_improvement numeric) from public, anon, authenticated;
grant execute on function public.apply_xp_event(p_event_type text, p_source_id text, p_improvement numeric) to authenticated;
grant execute on function public.apply_xp_event(p_event_type text, p_source_id text, p_improvement numeric) to service_role;
CREATE OR REPLACE FUNCTION public.consume_ai_quota(p_kind text DEFAULT 'chat'::text, p_daily_limit integer DEFAULT 60)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare uid uuid := auth.uid(); v_day date; v_calls integer; v_limit integer := least(greatest(coalesce(p_daily_limit, 60), 1), 200);
begin
  if uid is null then raise exception 'not authenticated'; end if;
  v_day := public.lucid_local_date(uid, now());
  insert into public.ai_usage(user_id, usage_date, kind, calls) values (uid, v_day, left(coalesce(p_kind, 'chat'), 32), 0)
    on conflict do nothing;
  update public.ai_usage set calls = calls + 1
   where user_id = uid and usage_date = v_day and kind = left(coalesce(p_kind, 'chat'), 32) and calls < v_limit
   returning calls into v_calls;
  if v_calls is null then
    return jsonb_build_object('allowed', false, 'limit', v_limit, 'remaining', 0);
  end if;
  return jsonb_build_object('allowed', true, 'limit', v_limit, 'remaining', v_limit - v_calls);
end $function$;
revoke all on function public.consume_ai_quota(p_kind text, p_daily_limit integer) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(p_kind text, p_daily_limit integer) to authenticated;
grant execute on function public.consume_ai_quota(p_kind text, p_daily_limit integer) to service_role;
CREATE OR REPLACE FUNCTION public.lucid_award_xp(p_uid uuid, p_event text, p_amount integer, p_source text DEFAULT NULL::text, p_daily_cap integer DEFAULT NULL::integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_amount integer := greatest(coalesce(p_amount, 0), 0);
  v_today_total integer;
  v_rows integer;
  v_old_level integer;
  v_total bigint;
  v_level integer;
begin
  if p_uid is null or v_amount = 0 then return 0; end if;
  if p_daily_cap is not null then
    select coalesce(sum(amount), 0) into v_today_total from public.xp_ledger
     where user_id = p_uid and event_type = p_event
       and public.lucid_local_date(p_uid, created_at) = public.lucid_local_date(p_uid, now());
    v_amount := least(v_amount, greatest(p_daily_cap - v_today_total, 0));
    if v_amount = 0 then return 0; end if;
  end if;

  insert into public.user_xp(user_id) values (p_uid) on conflict do nothing;
  insert into public.xp_ledger(user_id, event_type, amount, source_id)
  values (p_uid, p_event, v_amount, p_source)
  on conflict (user_id, event_type, (coalesce(source_id, ''))) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return 0; end if;

  select level into v_old_level from public.user_xp where user_id = p_uid for update;
  update public.user_xp set xp = xp + v_amount, updated_at = now() where user_id = p_uid
    returning xp into v_total;
  v_level := public.level_for_xp(v_total);
  update public.user_xp set level = v_level where user_id = p_uid;
  if v_level > coalesce(v_old_level, 1) then
    insert into public.user_levels(user_id, level, title) values (p_uid, v_level, public.level_title(v_level))
      on conflict do nothing;
    insert into public.notifications(user_id, type, title, body, action)
    values (p_uid, 'level_up', 'Level ' || v_level || ' reached',
            'You are now a ' || public.level_title(v_level) || '. Keep the momentum going.',
            jsonb_build_object('page', 'rewards'));
  end if;
  return v_amount;
end $function$;
revoke all on function public.lucid_award_xp(p_uid uuid, p_event text, p_amount integer, p_source text, p_daily_cap integer) from public, anon, authenticated;
grant execute on function public.lucid_award_xp(p_uid uuid, p_event text, p_amount integer, p_source text, p_daily_cap integer) to service_role;
CREATE OR REPLACE FUNCTION public.lucid_clamp_session()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  new.active_seconds := least(greatest(coalesce(new.active_seconds, 0), 0),
                              greatest(extract(epoch from (now() - coalesce(new.started_at, now())))::int + 60, 0));
  return new;
end $function$;
revoke all on function public.lucid_clamp_session() from public, anon, authenticated;
grant execute on function public.lucid_clamp_session() to anon;
grant execute on function public.lucid_clamp_session() to authenticated;
grant execute on function public.lucid_clamp_session() to public;
grant execute on function public.lucid_clamp_session() to service_role;
CREATE OR REPLACE FUNCTION public.lucid_events_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  new.occurred_at := now();               -- events cannot be back-dated by the client
  new.payload := coalesce(new.payload, '{}'::jsonb);
  return new;
end $function$;
revoke all on function public.lucid_events_guard() from public, anon, authenticated;
grant execute on function public.lucid_events_guard() to anon;
grant execute on function public.lucid_events_guard() to authenticated;
grant execute on function public.lucid_events_guard() to public;
grant execute on function public.lucid_events_guard() to service_role;
CREATE OR REPLACE FUNCTION public.lucid_local_date(p_uid uuid, p_ts timestamp with time zone DEFAULT now())
 RETURNS date
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select (p_ts at time zone public.lucid_tz(p_uid))::date
$function$;
revoke all on function public.lucid_local_date(p_uid uuid, p_ts timestamp with time zone) from public, anon, authenticated;
grant execute on function public.lucid_local_date(p_uid uuid, p_ts timestamp with time zone) to service_role;
CREATE OR REPLACE FUNCTION public.lucid_mirror_xp_to_profile()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  update public.profiles set xp = least(new.xp, 2147483647)::int, level = new.level
   where id = new.user_id and (xp is distinct from least(new.xp, 2147483647)::int or level is distinct from new.level);
  return new;
end $function$;
revoke all on function public.lucid_mirror_xp_to_profile() from public, anon, authenticated;
grant execute on function public.lucid_mirror_xp_to_profile() to anon;
grant execute on function public.lucid_mirror_xp_to_profile() to authenticated;
grant execute on function public.lucid_mirror_xp_to_profile() to public;
grant execute on function public.lucid_mirror_xp_to_profile() to service_role;
CREATE OR REPLACE FUNCTION public.lucid_on_item_progress()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_pages integer; v_total integer;
begin
  if new.completed and (tg_op = 'INSERT' or not coalesce(old.completed, false)) and new.item_key like 'page:%' then
    perform public.lucid_touch_streak(new.user_id);
    perform public.lucid_award_xp(new.user_id, 'page_read', 2, 'page:' || new.resource_id || ':' || new.item_key, 60);
    select case when (metadata->>'page_count') ~ '^[0-9]+$' then (metadata->>'page_count')::int end into v_total
      from public.lucid_resources where id = new.resource_id and type = 'pdf';
    if coalesce(v_total, 0) > 0 then
      select count(*) into v_pages from public.resource_item_progress
       where user_id = new.user_id and resource_id = new.resource_id and completed and item_key like 'page:%';
      if v_pages >= v_total then perform public.lucid_resource_completed(new.user_id, new.resource_id); end if;
    end if;
    perform public.lucid_refresh_goals(new.user_id);
    perform public.lucid_evaluate_badges(new.user_id);
  end if;
  return null;
end $function$;
revoke all on function public.lucid_on_item_progress() from public, anon, authenticated;
grant execute on function public.lucid_on_item_progress() to anon;
grant execute on function public.lucid_on_item_progress() to authenticated;
grant execute on function public.lucid_on_item_progress() to public;
grant execute on function public.lucid_on_item_progress() to service_role;
CREATE OR REPLACE FUNCTION public.lucid_on_learning_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  perform public.lucid_touch_streak(new.user_id);
  if new.event_type in ('ai_question', 'agent_question', 'onboarding_completed', 'goal_created', 'insight_action') then
    perform public.lucid_evaluate_badges(new.user_id);
  end if;
  if new.event_type = 'insight_action' and (new.payload->>'recommendation_id') ~ '^[0-9a-f-]{36}$' then
    update public.recommendations set accepted_at = coalesce(accepted_at, now())
     where id = (new.payload->>'recommendation_id')::uuid and user_id = new.user_id;
  end if;
  return null;
end $function$;
revoke all on function public.lucid_on_learning_event() from public, anon, authenticated;
grant execute on function public.lucid_on_learning_event() to anon;
grant execute on function public.lucid_on_learning_event() to authenticated;
grant execute on function public.lucid_on_learning_event() to public;
grant execute on function public.lucid_on_learning_event() to service_role;
CREATE OR REPLACE FUNCTION public.lucid_on_reading_session()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if coalesce(new.active_seconds, 0) > coalesce(old.active_seconds, 0) then
    perform public.lucid_touch_streak(new.user_id);
  end if;
  if new.ended_at is not null and old.ended_at is null then
    if coalesce(new.result->>'completed', 'false') = 'true' and coalesce(new.active_seconds, 0) >= 600 then
      perform public.lucid_award_xp(new.user_id, 'focus_completed', 20, 'focus:' || new.id, 200);
    end if;
    perform public.lucid_refresh_goals(new.user_id);
    perform public.lucid_evaluate_badges(new.user_id);
  end if;
  return null;
end $function$;
revoke all on function public.lucid_on_reading_session() from public, anon, authenticated;
grant execute on function public.lucid_on_reading_session() to anon;
grant execute on function public.lucid_on_reading_session() to authenticated;
grant execute on function public.lucid_on_reading_session() to public;
grant execute on function public.lucid_on_reading_session() to service_role;
CREATE OR REPLACE FUNCTION public.lucid_on_resource_added()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  perform public.lucid_evaluate_badges(new.owner_id);
  return null;
end $function$;
revoke all on function public.lucid_on_resource_added() from public, anon, authenticated;
grant execute on function public.lucid_on_resource_added() to anon;
grant execute on function public.lucid_on_resource_added() to authenticated;
grant execute on function public.lucid_on_resource_added() to public;
grant execute on function public.lucid_on_resource_added() to service_role;
CREATE OR REPLACE FUNCTION public.lucid_on_video_session()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare k integer; v_from integer; v_to integer; awarded integer := 0;
begin
  if coalesce(new.active_seconds, 0) > coalesce(old.active_seconds, 0) then
    perform public.lucid_touch_streak(new.user_id);
    v_from := floor(coalesce(old.active_seconds, 0) / 600.0)::int + 1;
    v_to := floor(coalesce(new.active_seconds, 0) / 600.0)::int;
    if v_to >= v_from then
      for k in v_from .. least(v_to, v_from + 12) loop
        awarded := awarded + public.lucid_award_xp(new.user_id, 'video_watch', 10, 'video:' || new.id || ':' || k, 120);
      end loop;
    end if;
  end if;
  if new.completed and not coalesce(old.completed, false) and new.resource_id is not null then
    perform public.lucid_resource_completed(new.user_id, new.resource_id);
    awarded := awarded + 1;
  end if;
  if awarded > 0 or (new.ended_at is not null and old.ended_at is null) then
    perform public.lucid_refresh_goals(new.user_id);
    perform public.lucid_evaluate_badges(new.user_id);
  end if;
  return null;
end $function$;
revoke all on function public.lucid_on_video_session() from public, anon, authenticated;
grant execute on function public.lucid_on_video_session() to anon;
grant execute on function public.lucid_on_video_session() to authenticated;
grant execute on function public.lucid_on_video_session() to public;
grant execute on function public.lucid_on_video_session() to service_role;
CREATE OR REPLACE FUNCTION public.lucid_resource_completed(p_uid uuid, p_resource uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_title text; v_amount integer;
begin
  v_amount := public.lucid_award_xp(p_uid, 'resource_completed', 100, 'resource:' || p_resource, 300);
  if v_amount > 0 then
    select title into v_title from public.lucid_resources where id = p_resource;
    insert into public.notifications(user_id, type, title, body, action)
    values (p_uid, 'resource', 'Completed: ' || left(coalesce(v_title, 'a resource'), 80),
            'Scheduled for a quick review so it sticks. +100 XP.', jsonb_build_object('page', 'library', 'resource', p_resource));
    perform public.lucid_schedule_review(p_uid, p_resource, 75);
  end if;
end $function$;
revoke all on function public.lucid_resource_completed(p_uid uuid, p_resource uuid) from public, anon, authenticated;
grant execute on function public.lucid_resource_completed(p_uid uuid, p_resource uuid) to service_role;
CREATE OR REPLACE FUNCTION public.lucid_schedule_review(p_uid uuid, p_resource uuid, p_score numeric DEFAULT 70)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare d interval;
begin
  if p_resource is null then return; end if;
  d := case when p_score < 50 then interval '1 day' when p_score < 70 then interval '2 days'
            when p_score < 85 then interval '4 days' else interval '7 days' end;
  update public.learning_journeys set next_review_at = now() + d, last_activity_at = now(), updated_at = now(),
         completion = greatest(completion, 100)
   where owner_id = p_uid and resource_id = p_resource;
  if not found then
    insert into public.learning_journeys(owner_id, resource_id, completion, next_review_at, last_activity_at)
    values (p_uid, p_resource, 100, now() + d, now())
    on conflict do nothing;
  end if;
end $function$;
revoke all on function public.lucid_schedule_review(p_uid uuid, p_resource uuid, p_score numeric) from public, anon, authenticated;
grant execute on function public.lucid_schedule_review(p_uid uuid, p_resource uuid, p_score numeric) to service_role;
CREATE OR REPLACE FUNCTION public.lucid_touch_streak(p_uid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_today date := public.lucid_local_date(p_uid, now()); v_last date; v_streak integer;
begin
  insert into public.user_xp(user_id) values (p_uid) on conflict do nothing;
  select last_active_date, streak_days into v_last, v_streak from public.user_xp where user_id = p_uid for update;
  if v_last = v_today then return; end if;
  if v_last = v_today - 1 then v_streak := coalesce(v_streak, 0) + 1; else v_streak := 1; end if;
  update public.user_xp
     set streak_days = v_streak, best_streak = greatest(best_streak, v_streak),
         last_active_date = v_today, updated_at = now()
   where user_id = p_uid;
end $function$;
revoke all on function public.lucid_touch_streak(p_uid uuid) from public, anon, authenticated;
grant execute on function public.lucid_touch_streak(p_uid uuid) to service_role;
CREATE OR REPLACE FUNCTION public.lucid_tz(p_uid uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select coalesce((select timezone from public.profiles where id = p_uid), 'Asia/Kolkata')
$function$;
revoke all on function public.lucid_tz(p_uid uuid) from public, anon, authenticated;
grant execute on function public.lucid_tz(p_uid uuid) to service_role;
CREATE OR REPLACE FUNCTION public.lucid_validate_profile_tz()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if new.timezone is null or not exists (select 1 from pg_timezone_names where name = new.timezone) then
    new.timezone := case when tg_op = 'UPDATE' then coalesce(old.timezone, 'Asia/Kolkata') else 'Asia/Kolkata' end;
  end if;
  return new;
end $function$;
revoke all on function public.lucid_validate_profile_tz() from public, anon, authenticated;
grant execute on function public.lucid_validate_profile_tz() to anon;
grant execute on function public.lucid_validate_profile_tz() to authenticated;
grant execute on function public.lucid_validate_profile_tz() to public;
grant execute on function public.lucid_validate_profile_tz() to service_role;
CREATE OR REPLACE FUNCTION public.submit_lucid_quiz_attempt(p_attempt_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_attempt public.quiz_attempts%rowtype;
  v_already boolean;
  v_total integer; v_answered integer; v_correct integer; v_skipped integer;
  v_duration integer; v_accuracy numeric; v_prev_best numeric;
  v_xp integer := 0; v_badges integer := 0;
  c record; acc numeric; v_res uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if p_attempt_id is null then raise exception 'attempt_id is required'; end if;

  select * into v_attempt from public.quiz_attempts a where a.id = p_attempt_id and a.user_id = v_uid for update;
  if not found then raise exception 'Quiz attempt not found or not owned by this learner'; end if;
  v_already := v_attempt.completed_at is not null;

  select count(*) into v_total from public.questions q where q.quiz_id = v_attempt.quiz_id;
  select count(*), count(*) filter (where a.is_correct is true),
         count(*) filter (where coalesce(a.answer->>'skipped', 'false') = 'true')
    into v_answered, v_correct, v_skipped from public.quiz_answers a where a.attempt_id = p_attempt_id;

  if v_total = 0 then raise exception 'This quiz has no questions'; end if;
  if v_answered < v_total then
    raise exception 'Answer or skip every question before submitting (% of % saved)', v_answered, v_total;
  end if;

  v_duration := greatest(0, extract(epoch from (coalesce(v_attempt.completed_at, now()) - v_attempt.started_at))::integer);
  v_accuracy := round(v_correct::numeric / v_total * 100, 1);

  select max(case when max_score > 0 then score / max_score * 100 end) into v_prev_best
    from public.quiz_attempts where user_id = v_uid and quiz_id = v_attempt.quiz_id and completed_at is not null and id <> p_attempt_id;

  update public.quiz_attempts set
    score = v_correct, max_score = v_total, skipped = (v_skipped > 0),
    completed_at = coalesce(completed_at, now()),
    result = coalesce(result, '{}'::jsonb) || jsonb_build_object(
      'source', 'practice_center', 'status', 'completed', 'answered', v_answered,
      'question_count', v_total, 'correct_count', v_correct, 'accuracy', v_accuracy,
      'skipped_count', v_skipped, 'duration_seconds', v_duration,
      'submitted_at', coalesce(result->'submitted_at', to_jsonb(now())))
  where id = p_attempt_id and user_id = v_uid;

  if not v_already then
    -- Concept mastery from the saved, server-graded answers (blended with prior evidence).
    for c in
      select q.concept_id, count(*) total, count(*) filter (where a.is_correct) correct
        from public.quiz_answers a join public.questions q on q.id = a.question_id
       where a.attempt_id = p_attempt_id and q.concept_id is not null
         and coalesce(a.answer->>'skipped', 'false') <> 'true'
       group by q.concept_id
    loop
      acc := round(c.correct::numeric / c.total * 100, 1);
      insert into public.concept_mastery(user_id, concept_id, exposure, understanding, recall, application, mastery, evidence, updated_at)
      values (v_uid, c.concept_id, 100, acc, acc, acc, public.compute_mastery(100, acc, acc, acc),
              jsonb_build_object('source', 'server_quiz_submit', 'attempts', 1, 'last_attempt_id', p_attempt_id,
                                 'last_correct', c.correct, 'last_total', c.total, 'updated', now()), now())
      on conflict (user_id, concept_id) do update set
        exposure = 100,
        understanding = round(least(100, case when concept_mastery.understanding <= 1 then concept_mastery.understanding * 100 else concept_mastery.understanding end) * 0.4 + acc * 0.6, 1),
        recall        = round(least(100, case when concept_mastery.recall <= 1 then concept_mastery.recall * 100 else concept_mastery.recall end) * 0.4 + acc * 0.6, 1),
        application   = round(least(100, case when concept_mastery.application <= 1 then concept_mastery.application * 100 else concept_mastery.application end) * 0.4 + acc * 0.6, 1),
        mastery = public.compute_mastery(100,
                    round(least(100, case when concept_mastery.understanding <= 1 then concept_mastery.understanding * 100 else concept_mastery.understanding end) * 0.4 + acc * 0.6, 1),
                    round(least(100, case when concept_mastery.recall <= 1 then concept_mastery.recall * 100 else concept_mastery.recall end) * 0.4 + acc * 0.6, 1),
                    round(least(100, case when concept_mastery.application <= 1 then concept_mastery.application * 100 else concept_mastery.application end) * 0.4 + acc * 0.6, 1)),
        evidence = coalesce(concept_mastery.evidence, '{}'::jsonb) || jsonb_build_object(
                    'source', 'server_quiz_submit',
                    'attempts', case when (concept_mastery.evidence->>'attempts') ~ '^[0-9]+$' then (concept_mastery.evidence->>'attempts')::int + 1 else 1 end,
                    'last_attempt_id', p_attempt_id, 'last_correct', c.correct, 'last_total', c.total, 'updated', now()),
        updated_at = now();
    end loop;

    v_xp := v_xp + public.lucid_award_xp(v_uid, 'quiz_completed',
              15 + case when v_accuracy >= 90 then 15 when v_accuracy >= 70 then 5 else 0 end,
              'quiz:' || p_attempt_id, 300);
    if v_prev_best is not null and v_accuracy > v_prev_best then
      v_xp := v_xp + public.lucid_award_xp(v_uid, 'test_score_improved', 25, 'improve:' || p_attempt_id, 100);
    end if;

    -- Spaced review for the quiz's source resources.
    for v_res in
      select distinct x::uuid from (
        select (select resource_id from public.quizzes where id = v_attempt.quiz_id)::text x
        union select jsonb_array_elements_text(coalesce(v_attempt.result->'resource_ids', '[]'::jsonb))
      ) s where x ~ '^[0-9a-f-]{36}$'
    loop
      update public.learning_journeys set next_review_at = now() +
             case when v_accuracy < 50 then interval '1 day' when v_accuracy < 70 then interval '2 days'
                  when v_accuracy < 85 then interval '4 days' else interval '7 days' end,
             last_activity_at = now(), updated_at = now()
       where owner_id = v_uid and resource_id = v_res;
    end loop;

    perform public.lucid_touch_streak(v_uid);
    perform public.lucid_refresh_goals(v_uid);
    v_badges := public.lucid_evaluate_badges(v_uid);
  end if;

  return jsonb_build_object('completed', true, 'attempt_id', p_attempt_id,
    'correct_count', v_correct, 'total_questions', v_total, 'answered_count', v_answered,
    'skipped_count', v_skipped, 'accuracy', v_accuracy, 'duration_seconds', v_duration,
    'xp_awarded', v_xp, 'new_badges', v_badges, 'previous_best', v_prev_best);
end $function$;
revoke all on function public.submit_lucid_quiz_attempt(p_attempt_id uuid) from public, anon, authenticated;
grant execute on function public.submit_lucid_quiz_attempt(p_attempt_id uuid) to authenticated;
grant execute on function public.submit_lucid_quiz_attempt(p_attempt_id uuid) to service_role;
CREATE OR REPLACE FUNCTION public.track_learning_event(p_event_type text, p_catalogue_id uuid DEFAULT NULL::uuid, p_resource_id uuid DEFAULT NULL::uuid, p_session_id uuid DEFAULT NULL::uuid, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS learning_events
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare uid uuid := auth.uid(); r public.learning_events;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_event_type is null or length(p_event_type) > 64 then raise exception 'invalid event type'; end if;
  insert into public.learning_events(user_id, catalogue_id, resource_id, session_id, event_type, payload)
  values (uid, p_catalogue_id, p_resource_id, p_session_id, p_event_type, left(coalesce(p_payload, '{}'::jsonb)::text, 8000)::jsonb)
  returning * into r;
  return r;
end $function$;
revoke all on function public.track_learning_event(p_event_type text, p_catalogue_id uuid, p_resource_id uuid, p_session_id uuid, p_payload jsonb) from public, anon, authenticated;
grant execute on function public.track_learning_event(p_event_type text, p_catalogue_id uuid, p_resource_id uuid, p_session_id uuid, p_payload jsonb) to authenticated;
grant execute on function public.track_learning_event(p_event_type text, p_catalogue_id uuid, p_resource_id uuid, p_session_id uuid, p_payload jsonb) to service_role;

-- Triggers
drop trigger if exists on_auth_user_created on auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
drop trigger if exists trg_lucid_clamp_reading on public.reading_sessions;
CREATE TRIGGER trg_lucid_clamp_reading BEFORE INSERT OR UPDATE OF active_seconds ON public.reading_sessions FOR EACH ROW EXECUTE FUNCTION lucid_clamp_session();
drop trigger if exists trg_lucid_clamp_video on public.video_sessions;
CREATE TRIGGER trg_lucid_clamp_video BEFORE INSERT OR UPDATE OF active_seconds ON public.video_sessions FOR EACH ROW EXECUTE FUNCTION lucid_clamp_session();
drop trigger if exists trg_lucid_events_guard on public.learning_events;
CREATE TRIGGER trg_lucid_events_guard BEFORE INSERT ON public.learning_events FOR EACH ROW EXECUTE FUNCTION lucid_events_guard();
drop trigger if exists trg_lucid_item_progress on public.resource_item_progress;
CREATE TRIGGER trg_lucid_item_progress AFTER INSERT OR UPDATE OF completed ON public.resource_item_progress FOR EACH ROW EXECUTE FUNCTION lucid_on_item_progress();
drop trigger if exists trg_lucid_learning_event on public.learning_events;
CREATE TRIGGER trg_lucid_learning_event AFTER INSERT ON public.learning_events FOR EACH ROW EXECUTE FUNCTION lucid_on_learning_event();
drop trigger if exists trg_lucid_mirror_xp on public.user_xp;
CREATE TRIGGER trg_lucid_mirror_xp AFTER INSERT OR UPDATE OF xp, level ON public.user_xp FOR EACH ROW EXECUTE FUNCTION lucid_mirror_xp_to_profile();
drop trigger if exists trg_lucid_profile_tz on public.profiles;
CREATE TRIGGER trg_lucid_profile_tz BEFORE INSERT OR UPDATE OF timezone ON public.profiles FOR EACH ROW EXECUTE FUNCTION lucid_validate_profile_tz();
drop trigger if exists trg_lucid_reading_session on public.reading_sessions;
CREATE TRIGGER trg_lucid_reading_session AFTER UPDATE ON public.reading_sessions FOR EACH ROW EXECUTE FUNCTION lucid_on_reading_session();
drop trigger if exists trg_lucid_resource_added on public.lucid_resources;
CREATE TRIGGER trg_lucid_resource_added AFTER INSERT ON public.lucid_resources FOR EACH ROW EXECUTE FUNCTION lucid_on_resource_added();
drop trigger if exists trg_lucid_video_session on public.video_sessions;
CREATE TRIGGER trg_lucid_video_session AFTER UPDATE ON public.video_sessions FOR EACH ROW EXECUTE FUNCTION lucid_on_video_session();

-- Privileges: the browser can no longer write XP, badges, mastery or quiz results directly
-- Writes to user_xp, user_badges, concept_mastery, quiz results and notifications are blocked by RLS:
-- their client write policies were dropped (see Policies below); only SECURITY DEFINER functions write them.
revoke insert, update on public.profiles from anon, authenticated;
grant insert (availability, avatar, avatar_url, bio, coaching_mode, display_name, energy_default, id, notification_settings, onboarding, reduced_motion, theme, timezone, visibility, weekly_goal) on public.profiles to authenticated;
grant update (availability, avatar, avatar_url, bio, coaching_mode, display_name, energy_default, notification_settings, onboarding, reduced_motion, theme, timezone, updated_at, visibility, weekly_goal) on public.profiles to authenticated;
-- Resulting table grants for authenticated at reconstruction time:
--   ai_usage: DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE
--   badges: DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE
--   concept_mastery: DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE
--   notifications: DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE
--   profiles: DELETE, REFERENCES, SELECT, TRIGGER, TRUNCATE
--   quiz_answers: DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE
--   quiz_attempts: DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE
--   user_badges: DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE
--   user_xp: DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE
--   xp_ledger: DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE

-- Policies changed or added
drop policy if exists "lucid mastery own" on public.concept_mastery;
drop policy if exists "lucid notifications own" on public.notifications;
drop policy if exists "lucid answers own" on public.quiz_answers;
drop policy if exists "lucid attempts own" on public.quiz_attempts;
drop policy if exists "lucid user badges own" on public.user_badges;
drop policy if exists "user xp update own" on public.user_xp;
drop policy if exists "notifications delete own" on public.notifications;
create policy "notifications delete own" on public.notifications as permissive for delete to authenticated
  using ((( SELECT auth.uid() AS uid) = user_id));
drop policy if exists "notifications read own" on public.notifications;
create policy "notifications read own" on public.notifications as permissive for select to authenticated
  using ((( SELECT auth.uid() AS uid) = user_id));
drop policy if exists "notifications update own" on public.notifications;
create policy "notifications update own" on public.notifications as permissive for update to authenticated
  using ((( SELECT auth.uid() AS uid) = user_id))
  with check ((( SELECT auth.uid() AS uid) = user_id));
drop policy if exists "quiz attempts delete own" on public.quiz_attempts;
create policy "quiz attempts delete own" on public.quiz_attempts as permissive for delete to authenticated
  using ((( SELECT auth.uid() AS uid) = user_id));
drop policy if exists "quiz attempts read own" on public.quiz_attempts;
create policy "quiz attempts read own" on public.quiz_attempts as permissive for select to authenticated
  using ((( SELECT auth.uid() AS uid) = user_id));
drop policy if exists "quiz answers read own" on public.quiz_answers;
create policy "quiz answers read own" on public.quiz_answers as permissive for select to authenticated
  using ((EXISTS ( SELECT 1
   FROM quiz_attempts a
  WHERE ((a.id = quiz_answers.attempt_id) AND (a.user_id = ( SELECT auth.uid() AS uid))))));
drop policy if exists "concept mastery read own" on public.concept_mastery;
create policy "concept mastery read own" on public.concept_mastery as permissive for select to authenticated
  using ((( SELECT auth.uid() AS uid) = user_id));
drop policy if exists "user badges read own" on public.user_badges;
create policy "user badges read own" on public.user_badges as permissive for select to authenticated
  using ((( SELECT auth.uid() AS uid) = user_id));
drop policy if exists "ai usage read own" on public.ai_usage;
create policy "ai usage read own" on public.ai_usage as permissive for select to authenticated
  using ((( SELECT auth.uid() AS uid) = user_id));

commit;

-- One-time data step (ran once on 2026-12-11, intentionally not repeated):
--   existing profiles.xp was imported into user_xp/xp_ledger as a 'legacy_import' ledger entry so nobody lost XP,
--   then lucid_evaluate_badges() was run for every user.

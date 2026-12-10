-- 20261211100100_learner_state_achievements_goals.sql
-- RECONSTRUCTED from the live leafline database state after it was applied on 2026-12-11 (Lucid upgrade).
-- The original file was lost when the build machine restarted; this file is regenerated from pg_catalog
-- (pg_get_functiondef / pg_get_triggerdef / pg_policies / grants) and is idempotent: safe to re-run.
-- One-time data steps that ran on 2026-12-11 (XP import from profiles.xp into user_xp / xp_ledger and the
-- badge catch-up) are NOT repeated here; see the note at the end.
-- Backups taken first: private.backup_20261211_{profiles,user_xp,user_badges,concept_mastery,learning_goals,badges}.
begin;

-- Columns
alter table public.badges add column if not exists hidden boolean default false;
alter table public.badges add column if not exists hint text;
alter table public.badges add column if not exists icon text;
alter table public.badges add column if not exists metric text;
alter table public.badges add column if not exists sort integer default 100;
alter table public.badges add column if not exists target numeric;
alter table public.badges add column if not exists xp_reward integer default 50;
alter table public.learning_goals add column if not exists progress numeric default 0;
alter table public.learning_goals add column if not exists resource_id uuid;
alter table public.learning_goals add column if not exists updated_at timestamptz default now();

-- Achievements catalogue (13 original + 12 new)
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('6949667a-c46c-4cb4-b904-257ffbcf11e6', 'first-steps', 'First Steps', 'getting_started', 'Finish the Lucid welcome walkthrough.', '{"onboarding": 1}'::jsonb, 'onboarding_done', '1', 50, false, 10, 'flag', 'Complete the welcome walkthrough')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('26589c77-3c0f-4b32-a389-886449b3d15b', 'first-upload', 'First Resource', 'getting_started', 'Add your first PDF or video to the library.', '{"resources_added": 1}'::jsonb, 'resources_added', '1', 25, false, 11, 'upload', 'Add a PDF or YouTube video')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('60c89125-d1b3-4990-9aa8-acaf976a7aaa', 'first-quiz', 'First Quiz', 'getting_started', 'Submit your first practice quiz.', '{"quizzes": 1}'::jsonb, 'quizzes_submitted', '1', 25, false, 12, 'check', 'Generate and submit a quiz in Practice')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('a5419cf1-fbe4-40a7-b77b-c4240f23b057', 'first-goal', 'Goal Setter', 'getting_started', 'Set your first learning goal.', '{"goals": 1}'::jsonb, 'goals_created', '1', 25, false, 13, 'target', 'Create a goal on the Goals page')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('101defe4-453a-42c1-ad34-4292e9f18922', 'resource-1', 'First Resource Complete', 'completion', 'Complete your first learning resource.', '{"resources": 1}'::jsonb, 'resources_completed', '1', 50, false, 20, 'book', 'Finish every page of a PDF or 90% of a video')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('a2b526b4-9ae6-4b19-9d23-3073af0e1dcc', 'resource-5', 'Five Resources Complete', 'completion', 'Complete five learning resources.', '{"resources": 5}'::jsonb, 'resources_completed', '5', 100, false, 21, 'books', 'Complete five resources')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('017a067c-087b-4949-9e3f-55de61186a18', 'catalogue-finisher', 'Catalogue Finisher', 'completion', 'Complete every resource in a catalogue.', '{"catalogues": 1}'::jsonb, 'catalogues_completed', '1', 150, false, 22, 'folder', 'Finish all items in one catalogue')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('07086bdd-385e-41e7-ac81-2e1e00f8a141', 'streak-7', '7 Day Consistency', 'consistency', 'Learn on seven days in a row.', '{"days": 7}'::jsonb, 'best_streak', '7', 75, false, 30, 'flame', 'Study a little every day')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('8d0efb01-e5b1-4a72-9c67-49cff818eb38', 'streak-30', '30 Day Consistency', 'consistency', 'Learn on thirty days in a row.', '{"days": 30}'::jsonb, 'best_streak', '30', 200, false, 31, 'flame', 'Keep a 30-day streak')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('4749a605-583a-457e-a689-b2672b55c5f4', 'streak-100', '100 Day Consistency', 'consistency', 'Learn on one hundred days in a row.', '{"days": 100}'::jsonb, 'best_streak', '100', 500, false, 32, 'flame', 'Keep a 100-day streak')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('c9fc82b5-d7f7-47a4-a1d0-b2a90cc77183', 'deep-10', '10 Focus Sessions', 'deep_work', 'Complete ten focused sessions of 25 minutes or more.', '{"sessions": 10}'::jsonb, 'deep_sessions', '10', 100, false, 40, 'bolt', 'Run 25-minute focus sessions in the Reader or Video room')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('464ce0e2-ea02-43d9-a397-01022dafb3d1', 'deep-50', '50 Focus Sessions', 'deep_work', 'Complete fifty focused sessions of 25 minutes or more.', '{"sessions": 50}'::jsonb, 'deep_sessions', '50', 250, false, 41, 'bolt', 'Fifty deep-work sessions')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('7934710a-38c2-4d6d-94e7-c50ab7f42a54', 'pages-100', '100 Pages', 'reading', 'Read one hundred PDF pages.', '{"pages": 100}'::jsonb, 'pages_read', '100', 75, false, 50, 'page', 'Mark pages complete in the Reader')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('e374e840-32e9-4a1c-a756-89419bd26da9', 'pages-1000', '1,000 Pages', 'reading', 'Read one thousand PDF pages.', '{"pages": 1000}'::jsonb, 'pages_read', '1000', 300, false, 51, 'page', 'Keep reading')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('41030467-e95f-4a0d-a86a-f456e716849e', 'video-10h', 'Video Learner', 'reading', 'Watch ten hours of lessons.', '{"video_minutes": 600}'::jsonb, 'video_minutes', '600', 100, false, 52, 'play', 'Watch lessons in the Video classroom')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('98c5cbb3-ccd5-4b1c-a12e-d6d8509c5268', 'video-50h', 'Lecture Marathon', 'reading', 'Watch fifty hours of lessons.', '{"video_minutes": 3000}'::jsonb, 'video_minutes', '3000', 300, false, 53, 'play', 'Fifty hours of lessons')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('38515d04-9c55-4c75-b495-78c53b9f10f3', 'practice-50', '50 Questions', 'practice', 'Answer fifty practice questions.', '{"questions": 50}'::jsonb, 'answers_total', '50', 75, false, 60, 'brain', 'Answer quiz questions in Practice')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('85b306df-4180-4bf4-83ca-2a95da114c82', 'practice-250', '250 Questions', 'practice', 'Answer two hundred and fifty practice questions.', '{"questions": 250}'::jsonb, 'answers_total', '250', 200, false, 61, 'brain', 'Keep practising')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('20b1cf89-ba86-4c73-bc55-7487fb87973e', 'sharpshooter', 'Sharpshooter', 'practice', 'Score 90% or more on a quiz of five or more questions.', '{"best_pct": 90}'::jsonb, 'best_quiz_pct', '90', 100, false, 62, 'crosshair', 'Score 90%+ on a 5+ question quiz')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('c2ef0946-a024-408d-8db2-a7d306bfde68', 'comeback', 'Comeback', 'practice', 'Improve a quiz score by 20 points on a retake.', '{"improvement": 20}'::jsonb, 'quiz_improvement', '20', 100, false, 63, 'trend', 'Retake a quiz and beat your score by 20 points')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('6a5ab5f8-a7ba-414b-9882-0e2f81d07075', 'concept-master', 'Concept Master', 'practice', 'Reach 80% mastery on five concepts.', '{"concepts": 5}'::jsonb, 'concepts_mastered', '5', 150, false, 64, 'star', 'Push five concepts to 80% mastery')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('6def46f9-0a63-4485-b31b-2f42effac926', 'goal-getter', 'Goal Getter', 'goals', 'Complete your first learning goal.', '{"goals": 1}'::jsonb, 'goals_completed', '1', 50, false, 70, 'trophy', 'Complete any goal')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('45ac155b-21a4-46dd-b756-f1fe62a2c7da', 'goal-streak', 'On Schedule', 'goals', 'Complete three goals before their deadline.', '{"goals_on_time": 3}'::jsonb, 'goals_on_time', '3', 150, false, 71, 'calendar', 'Finish three goals on time')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('4016f7e3-3ae3-4a54-bd2b-3c17eacdb826', 'room-10', '10 Room Contributions', 'collaboration', 'Make ten useful room contributions.', '{"contributions": 10}'::jsonb, 'room_contributions', '10', 50, true, 90, 'users', 'Available when Study Rooms return')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;
insert into public.badges (id, slug, name, family, description, rule, metric, target, xp_reward, hidden, sort, icon, hint) values ('8f12634e-74b6-4435-b8f8-f842977bd153', 'room-50', '50 Room Contributions', 'collaboration', 'Make fifty useful room contributions.', '{"contributions": 50}'::jsonb, 'room_contributions', '50', 100, true, 91, 'users', 'Available when Study Rooms return')
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, family=excluded.family, description=excluded.description, rule=excluded.rule, metric=excluded.metric, target=excluded.target, xp_reward=excluded.xp_reward, hidden=excluded.hidden, sort=excluded.sort, icon=excluded.icon, hint=excluded.hint;

-- Learner state, achievements, goals, onboarding, notifications
CREATE OR REPLACE FUNCTION public.get_achievements()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare uid uuid := auth.uid(); m jsonb;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  m := public.lucid_learner_metrics(uid);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'slug', b.slug, 'name', b.name, 'family', b.family, 'description', b.description, 'hint', b.hint,
      'icon', b.icon, 'xp_reward', b.xp_reward, 'target', b.target, 'metric', b.metric,
      'progress', least(coalesce((m->>b.metric)::numeric, 0), b.target),
      'pct', case when b.target > 0 then least(100, round(coalesce((m->>b.metric)::numeric, 0) / b.target * 100)) else 0 end,
      'earned_at', ub.awarded_at, 'earned', ub.awarded_at is not null
    ) order by b.sort, b.name)
    from public.badges b left join public.user_badges ub on ub.badge_id = b.id and ub.user_id = uid
    where not b.hidden and b.metric is not null), '[]'::jsonb);
end $function$;
revoke all on function public.get_achievements() from public, anon, authenticated;
grant execute on function public.get_achievements() to authenticated;
grant execute on function public.get_achievements() to service_role;
CREATE OR REPLACE FUNCTION public.get_learner_state()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  uid uuid := auth.uid();
  p public.profiles; m jsonb; tz text; week_start timestamptz; today date;
  v_xp bigint; v_level integer; v_floor bigint; v_next bigint;
  week jsonb; activity jsonb; goals jsonb; ach jsonb; checklist jsonb; signals jsonb; cont jsonb; insight jsonb;
  hours jsonb; weak jsonb; stalled jsonb; reviews integer; trend jsonb; unread integer; ach_list jsonb;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  -- Catch up anything that should already be true (first badges, goal completion).
  perform public.lucid_refresh_goals(uid);
  perform public.lucid_evaluate_badges(uid);

  select * into p from public.profiles where id = uid;
  m := public.lucid_learner_metrics(uid);
  tz := coalesce(p.timezone, 'Asia/Kolkata');
  today := (now() at time zone tz)::date;
  week_start := date_trunc('week', now() at time zone tz) at time zone tz;

  v_xp := coalesce((m->>'xp')::bigint, 0);
  v_level := public.level_for_xp(v_xp);
  select coalesce(max(t), 0) into v_floor from (values (0),(100),(250),(500),(800),(1200),(1700),(2300),(3000),(4000)) s(t) where t <= v_xp;
  if v_xp >= 4000 then v_floor := 4000 + floor((v_xp - 4000) / 1000.0) * 1000; end if;
  select coalesce(min(t), v_floor + 1000) into v_next from (values (100),(250),(500),(800),(1200),(1700),(2300),(3000),(4000)) s(t) where t > v_xp;
  if v_xp >= 4000 then v_next := v_floor + 1000; end if;

  select jsonb_build_object(
    'focus_minutes', round(coalesce((select sum(active_seconds) from public.reading_sessions where user_id = uid and started_at >= week_start), 0) / 60.0),
    'video_minutes', round(coalesce((select sum(active_seconds) from public.video_sessions where user_id = uid and started_at >= week_start), 0) / 60.0),
    'pages', (select count(*) from public.resource_item_progress where user_id = uid and completed and item_key like 'page:%' and last_activity_at >= week_start),
    'videos', (select count(distinct resource_id) from public.video_sessions where user_id = uid and started_at >= week_start and active_seconds > 30),
    'questions', (select count(*) from public.quiz_answers a join public.quiz_attempts t on t.id = a.attempt_id
                   where t.user_id = uid and t.started_at >= week_start and coalesce(a.answer->>'skipped', 'false') <> 'true'),
    'quizzes', (select count(*) from public.quiz_attempts where user_id = uid and completed_at >= week_start),
    'goal_minutes', coalesce(p.weekly_goal, 200)
  ) into week;
  week := week || jsonb_build_object('total_minutes', (week->>'focus_minutes')::int + (week->>'video_minutes')::int,
    'pct', least(100, round(((week->>'focus_minutes')::numeric + (week->>'video_minutes')::numeric) / greatest(coalesce(p.weekly_goal, 200), 1) * 100)));

  select jsonb_agg(jsonb_build_object('date', d::date, 'minutes', coalesce(mins, 0), 'events', coalesce(evs, 0)) order by d)
    into activity
    from generate_series(today - 13, today, interval '1 day') d
    left join (
      select (started_at at time zone tz)::date as dday, round(sum(active_seconds) / 60.0) mins from (
        select started_at, active_seconds from public.reading_sessions where user_id = uid and started_at >= now() - interval '15 days'
        union all select started_at, active_seconds from public.video_sessions where user_id = uid and started_at >= now() - interval '15 days') s
      group by 1) a on a.dday = d::date
    left join (
      select (occurred_at at time zone tz)::date as dday, count(*) evs from public.learning_events
       where user_id = uid and occurred_at >= now() - interval '15 days' group by 1) e on e.dday = d::date;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', g.id, 'title', g.title, 'description', g.description, 'target_type', g.target_type,
      'target_value', g.target_value, 'deadline', g.deadline, 'status', g.status, 'catalogue_id', g.catalogue_id,
      'resource_id', g.resource_id, 'created_at', g.created_at, 'completed_at', g.completed_at,
      'current', cur, 'pct', pct,
      'pace', case
        when g.status = 'completed' then 'done'
        when g.deadline is null then 'open'
        when g.deadline < now() then 'overdue'
        when g.target_type <> 'milestone' and coalesce(g.target_value, 0) > 0
             and pct < 100 * extract(epoch from now() - g.created_at) / greatest(extract(epoch from g.deadline - g.created_at), 1) - 15 then 'at_risk'
        else 'on_track' end
    ) order by (g.status = 'completed'), g.deadline nulls last, g.created_at desc), '[]'::jsonb)
    into goals
    from (
      select g0.*, public.lucid_goal_current(uid, g0, m) cur,
             case when g0.target_type = 'milestone' then case when g0.status = 'completed' then 100 else 0 end
                  when coalesce(g0.target_value, 0) > 0 then least(100, round(public.lucid_goal_current(uid, g0, m) / g0.target_value * 100))
                  else 0 end pct
        from public.learning_goals g0 where g0.owner_id = uid) g;

  ach_list := public.get_achievements();
  select jsonb_build_object(
    'earned', count(*) filter (where (a->>'earned')::boolean),
    'total', count(*),
    'next', coalesce((select jsonb_agg(x) from (select a2 x from jsonb_array_elements(ach_list) a2
                       where not (a2->>'earned')::boolean order by (a2->>'pct')::numeric desc, (a2->>'target')::numeric limit 3) n), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(x) from (select a3 x from jsonb_array_elements(ach_list) a3
                       where (a3->>'earned')::boolean order by a3->>'earned_at' desc limit 3) r), '[]'::jsonb))
    into ach from jsonb_array_elements(ach_list) a;

  checklist := jsonb_build_array(
    jsonb_build_object('key', 'goal', 'label', 'Set a learning goal', 'done', (m->>'goals_created')::int > 0, 'page', 'goals'),
    jsonb_build_object('key', 'resource', 'label', 'Add a PDF or YouTube video', 'done', (m->>'resources_added')::int > 0, 'page', 'library'),
    jsonb_build_object('key', 'study', 'label', 'Read a page or watch a lesson', 'done', (m->>'pages_read')::int > 0 or (m->>'video_minutes')::int > 0, 'page', 'library'),
    jsonb_build_object('key', 'focus', 'label', 'Finish a focus session', 'done', exists (select 1 from public.reading_sessions where user_id = uid and ended_at is not null and active_seconds >= 300), 'page', 'reader'),
    jsonb_build_object('key', 'quiz', 'label', 'Submit a practice quiz', 'done', (m->>'quizzes_submitted')::int > 0, 'page', 'practice'),
    jsonb_build_object('key', 'ai', 'label', 'Ask the AI Guide a question', 'done', (m->>'ai_questions')::int > 0, 'page', 'aiGuide'));

  -- Insight signals (deterministic, computed from recorded evidence only)
  select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(c.title, 'Concept'), 'mastery', round(x.m), 'evidence', x.attempts) order by x.m), '[]'::jsonb)
    into weak from (
      select cm.concept_id, case when cm.mastery <= 1 then cm.mastery * 100 else cm.mastery end m,
             case when (cm.evidence->>'attempts') ~ '^[0-9]+$' then (cm.evidence->>'attempts')::int else 1 end attempts
        from public.concept_mastery cm where cm.user_id = uid
       order by 2 asc limit 3) x left join public.concepts c on c.id = x.concept_id
    where x.m < 70;

  select count(*) into reviews from public.learning_journeys where owner_id = uid and next_review_at is not null and next_review_at <= now();

  select coalesce(jsonb_agg(jsonb_build_object('resource_id', st.resource_id, 'title', st.title, 'type', st.type,
                  'days_idle', st.days_idle) order by st.last_at desc), '[]'::jsonb)
    into stalled from (
      select s.resource_id, r.title, r.type, s.last_at, (today - (s.last_at at time zone tz)::date) days_idle
        from (
          select resource_id, max(at) last_at from (
            select resource_id, last_activity_at at from public.resource_item_progress where user_id = uid
            union all select resource_id, coalesce(ended_at, started_at) from public.video_sessions where user_id = uid
            union all select resource_id, coalesce(ended_at, started_at) from public.reading_sessions where user_id = uid) z
          where resource_id is not null group by resource_id
          having max(at) < now() - interval '7 days' and max(at) > now() - interval '60 days') s
        join public.lucid_resources r on r.id = s.resource_id and r.owner_id = uid
       where s.resource_id not in (select distinct resource_id from public.video_sessions where user_id = uid and completed and resource_id is not null)
       order by s.last_at desc limit 3) st;

  select jsonb_build_object('window', case when h < 5 then 'late night' when h < 12 then 'morning' when h < 17 then 'afternoon' when h < 21 then 'evening' else 'night' end,
                            'hour', h, 'minutes', mins)
    into hours from (
      select extract(hour from started_at at time zone tz)::int h, round(sum(active_seconds) / 60.0) mins from (
        select started_at, active_seconds from public.reading_sessions where user_id = uid and started_at >= now() - interval '60 days'
        union all select started_at, active_seconds from public.video_sessions where user_id = uid and started_at >= now() - interval '60 days') s
      group by 1 order by 2 desc limit 1) b where mins >= 10;

  select jsonb_build_object('recent', round(avg(pct) filter (where rn <= 3)), 'previous', round(avg(pct) filter (where rn between 4 and 6)), 'attempts', count(*))
    into trend from (
      select case when max_score > 0 then score / max_score * 100 end pct, row_number() over (order by completed_at desc) rn
        from public.quiz_attempts where user_id = uid and completed_at is not null) t;

  signals := jsonb_build_object(
    'active_days_14', (select count(*) from jsonb_array_elements(activity) a where (a->>'events')::int > 0 or (a->>'minutes')::int > 0),
    'streak', m->'streak_days',
    'weekly_minutes', week->'total_minutes', 'weekly_goal', week->'goal_minutes',
    'minutes_left', greatest(0, (week->>'goal_minutes')::int - (week->>'total_minutes')::int),
    'days_left_in_week', 7 - extract(isodow from now() at time zone tz)::int,
    'weak_concepts', weak, 'reviews_due', reviews, 'stalled', stalled, 'best_window', hours, 'quiz_trend', trend,
    'goals_at_risk', (select coalesce(jsonb_agg(jsonb_build_object('id', x->'id', 'title', x->'title', 'pct', x->'pct')), '[]'::jsonb)
                        from jsonb_array_elements(goals) x where x->>'pace' in ('at_risk', 'overdue')));

  select jsonb_build_object('resource_id', r.id, 'title', r.title, 'type', r.type, 'at', z.at)
    into cont from (
      select resource_id, max(at) at from (
        select resource_id, last_activity_at at from public.resource_item_progress where user_id = uid
        union all select resource_id, coalesce(ended_at, started_at) from public.video_sessions where user_id = uid
        union all select resource_id, coalesce(ended_at, started_at) from public.reading_sessions where user_id = uid) q
      where resource_id is not null group by resource_id order by 2 desc limit 1) z
    join public.lucid_resources r on r.id = z.resource_id and r.owner_id = uid;

  select jsonb_build_object('findings', evidence->'findings', 'actions', evidence->'actions', 'generated_at', detected_at,
                            'source', evidence->>'source', 'model', evidence->>'model')
    into insight from public.learning_patterns where user_id = uid and pattern_key = 'ai_insight' and active;

  select count(*) into unread from public.notifications where user_id = uid and read_at is null;

  return jsonb_build_object(
    'generated_at', now(), 'timezone', tz,
    'profile', jsonb_build_object('id', uid, 'display_name', p.display_name, 'avatar_url', p.avatar_url, 'bio', p.bio,
                 'weekly_goal', coalesce(p.weekly_goal, 200), 'coaching_mode', p.coaching_mode, 'theme', p.theme,
                 'reduced_motion', p.reduced_motion, 'notification_settings', p.notification_settings,
                 'visibility', p.visibility, 'onboarding', coalesce(p.onboarding, '{}'::jsonb), 'availability', p.availability),
    'xp', jsonb_build_object('total', v_xp, 'level', v_level, 'title', public.level_title(v_level),
                 'level_floor', v_floor, 'next_level_xp', v_next,
                 'pct', case when v_next > v_floor then round((v_xp - v_floor)::numeric / (v_next - v_floor) * 100) else 100 end),
    'streak', jsonb_build_object('current', m->'streak_days', 'best', m->'best_streak',
                 'active_today', exists (select 1 from public.user_xp where user_id = uid and last_active_date = today)),
    'week', week, 'activity', activity, 'metrics', m, 'goals', goals, 'achievements', ach,
    'checklist', checklist, 'signals', signals, 'continue', cont, 'insight', insight,
    'unread_notifications', unread);
end $function$;
revoke all on function public.get_learner_state() from public, anon, authenticated;
grant execute on function public.get_learner_state() to authenticated;
grant execute on function public.get_learner_state() to service_role;
CREATE OR REPLACE FUNCTION public.lucid_evaluate_badges(p_uid uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare m jsonb; b record; v numeric; n integer := 0; rows_in integer;
begin
  if p_uid is null then return 0; end if;
  m := public.lucid_learner_metrics(p_uid);
  for b in
    select bd.* from public.badges bd
     where bd.metric is not null and bd.target is not null and not bd.hidden
       and not exists (select 1 from public.user_badges ub where ub.user_id = p_uid and ub.badge_id = bd.id)
     order by bd.sort
  loop
    v := coalesce((m->>b.metric)::numeric, 0);
    if v >= b.target then
      insert into public.user_badges(user_id, badge_id, metadata)
      values (p_uid, b.id, jsonb_build_object('evidence', v, 'target', b.target, 'metric', b.metric, 'source', 'server'))
      on conflict do nothing;
      get diagnostics rows_in = row_count;
      if rows_in > 0 then
        n := n + 1;
        perform public.lucid_award_xp(p_uid, 'badge_earned', b.xp_reward, 'badge:' || b.slug, null);
        insert into public.notifications(user_id, type, title, body, action)
        values (p_uid, 'badge', 'Achievement unlocked: ' || b.name, b.description || ' (+' || b.xp_reward || ' XP)',
                jsonb_build_object('page', 'rewards', 'badge', b.slug));
      end if;
    end if;
  end loop;
  return n;
end $function$;
revoke all on function public.lucid_evaluate_badges(p_uid uuid) from public, anon, authenticated;
grant execute on function public.lucid_evaluate_badges(p_uid uuid) to service_role;
CREATE OR REPLACE FUNCTION public.lucid_goal_current(p_uid uuid, g learning_goals, m jsonb)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v numeric := 0;
begin
  if g.target_type = 'resource_completion' then
    if g.catalogue_id is not null then
      with pages as (
        select resource_id, count(*) n from public.resource_item_progress
         where user_id = p_uid and completed and item_key like 'page:%' group by resource_id)
      select count(*) into v from public.catalogue_resources cr join public.lucid_resources r on r.id = cr.resource_id
       where cr.catalogue_id = g.catalogue_id and coalesce(cr.status, 'active') = 'active'
         and ( exists (select 1 from public.video_sessions s where s.user_id = p_uid and s.resource_id = r.id and s.completed)
            or (r.type = 'pdf' and (r.metadata->>'page_count') ~ '^[0-9]+$' and (r.metadata->>'page_count')::int > 0
                and coalesce((select n from pages where pages.resource_id = r.id), 0) >= (r.metadata->>'page_count')::int));
    else
      v := coalesce((m->>'resources_completed')::numeric, 0);
    end if;
  elsif g.target_type = 'mastery_target' then v := coalesce((m->>'avg_mastery')::numeric, 0);
  elsif g.target_type = 'focus_hours' then v := coalesce((m->>'study_hours')::numeric, 0);
  elsif g.target_type = 'quiz_accuracy' then v := coalesce((m->>'avg_quiz_pct')::numeric, 0);
  elsif g.target_type = 'pages_read' then v := coalesce((m->>'pages_read')::numeric, 0);
  elsif g.target_type = 'streak_days' then v := coalesce((m->>'best_streak')::numeric, 0);
  else v := case when g.status = 'completed' then 1 else 0 end;
  end if;
  return round(coalesce(v, 0), 1);
end $function$;
revoke all on function public.lucid_goal_current(p_uid uuid, g learning_goals, m jsonb) from public, anon, authenticated;
grant execute on function public.lucid_goal_current(p_uid uuid, g learning_goals, m jsonb) to service_role;
CREATE OR REPLACE FUNCTION public.lucid_learner_metrics(p_uid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare r jsonb;
begin
  with
  pages as (
    select resource_id, count(*) n from public.resource_item_progress
     where user_id = p_uid and completed and item_key like 'page:%' group by resource_id),
  pdf_done as (
    select r.id from public.lucid_resources r join pages p on p.resource_id = r.id
     where r.owner_id = p_uid and r.type = 'pdf'
       and (r.metadata->>'page_count') ~ '^[0-9]+$' and (r.metadata->>'page_count')::int > 0
       and p.n >= (r.metadata->>'page_count')::int),
  vid_done as (select distinct resource_id id from public.video_sessions where user_id = p_uid and completed and resource_id is not null),
  done as (select id from pdf_done union select id from vid_done),
  cats as (
    select c.id, count(cr.resource_id) total, count(cr.resource_id) filter (where cr.resource_id in (select id from done)) finished
      from public.catalogues c join public.catalogue_resources cr on cr.catalogue_id = c.id and coalesce(cr.status, 'active') = 'active'
     where c.owner_id = p_uid group by c.id),
  att as (
    select quiz_id, completed_at, score, max_score, case when max_score > 0 then score / max_score * 100 end pct
      from public.quiz_attempts where user_id = p_uid and completed_at is not null),
  imp as (
    select quiz_id, max(pct) - (array_agg(pct order by completed_at))[1] gain from att where pct is not null group by quiz_id having count(*) > 1),
  ans as (
    select count(*) filter (where coalesce(a.answer->>'skipped', 'false') <> 'true') n
      from public.quiz_answers a join public.quiz_attempts t on t.id = a.attempt_id where t.user_id = p_uid),
  rs as (select coalesce(sum(active_seconds), 0) secs, count(*) filter (where active_seconds >= 1500) deep from public.reading_sessions where user_id = p_uid),
  vs as (select coalesce(sum(active_seconds), 0) secs, count(*) filter (where active_seconds >= 1500) deep from public.video_sessions where user_id = p_uid),
  cm as (select case when mastery <= 1 then mastery * 100 else mastery end m from public.concept_mastery where user_id = p_uid),
  g as (select count(*) created, count(*) filter (where status = 'completed') completed,
               count(*) filter (where status = 'completed' and (deadline is null or completed_at <= deadline)) on_time
          from public.learning_goals where owner_id = p_uid),
  ev as (select count(distinct public.lucid_local_date(p_uid, occurred_at)) days,
                count(*) filter (where event_type in ('ai_question', 'agent_question')) ai
           from public.learning_events where user_id = p_uid),
  x as (select coalesce(xp, 0) xp, coalesce(streak_days, 0) streak, greatest(coalesce(best_streak, 0), coalesce(streak_days, 0)) best,
               last_active_date from public.user_xp where user_id = p_uid)
  select jsonb_build_object(
    'resources_added',      (select count(*) from public.lucid_resources where owner_id = p_uid),
    'resources_completed',  (select count(*) from done),
    'catalogues_completed', (select count(*) from cats where total > 0 and finished = total),
    'pages_read',           (select coalesce(sum(n), 0) from pages),
    'focus_minutes',        (select round(secs / 60.0) from rs),
    'video_minutes',        (select round(secs / 60.0) from vs),
    'study_hours',          round(((select secs from rs) + (select secs from vs)) / 3600.0, 1),
    'deep_sessions',        (select deep from rs) + (select deep from vs),
    'answers_total',        (select n from ans),
    'quizzes_submitted',    (select count(*) from att),
    'avg_quiz_pct',         (select round(avg(pct), 1) from att where pct is not null),
    'best_quiz_pct',        coalesce((select round(max(pct), 1) from att where max_score >= 5), 0),
    'quiz_improvement',     coalesce((select round(max(gain), 1) from imp), 0),
    'concepts_tracked',     (select count(*) from cm),
    'concepts_mastered',    (select count(*) from cm where m >= 80),
    'avg_mastery',          (select round(avg(m), 1) from cm),
    'goals_created',        (select created from g),
    'goals_completed',      (select completed from g),
    'goals_on_time',        (select on_time from g),
    'active_days',          (select days from ev),
    'ai_questions',         (select ai from ev),
    'xp',                   coalesce((select xp from x), 0),
    'streak_days',          case when (select last_active_date from x) >= public.lucid_local_date(p_uid, now()) - 1
                                 then coalesce((select streak from x), 0) else 0 end,
    'best_streak',          coalesce((select best from x), 0),
    'onboarding_done',      (select case when onboarding ? 'completed_at' then 1 else 0 end from public.profiles where id = p_uid),
    'room_contributions',   0
  ) into r;
  return r;
end $function$;
revoke all on function public.lucid_learner_metrics(p_uid uuid) from public, anon, authenticated;
grant execute on function public.lucid_learner_metrics(p_uid uuid) to service_role;
CREATE OR REPLACE FUNCTION public.lucid_on_goal_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if tg_op = 'UPDATE' and new.status = 'completed' and coalesce(old.status, '') <> 'completed' then
    if new.completed_at is null then
      update public.learning_goals set completed_at = now() where id = new.id;
    end if;
    perform public.lucid_award_xp(new.owner_id, 'goal_completed', 100, 'goal:' || new.id, 300);
    insert into public.notifications(user_id, type, title, body, action)
    values (new.owner_id, 'goal', 'Goal completed: ' || left(new.title, 80), 'Nice work. +100 XP added to your progress.',
            jsonb_build_object('page', 'goals', 'goal', new.id));
  end if;
  perform public.lucid_evaluate_badges(new.owner_id);
  return null;
end $function$;
revoke all on function public.lucid_on_goal_change() from public, anon, authenticated;
grant execute on function public.lucid_on_goal_change() to anon;
grant execute on function public.lucid_on_goal_change() to authenticated;
grant execute on function public.lucid_on_goal_change() to public;
grant execute on function public.lucid_on_goal_change() to service_role;
CREATE OR REPLACE FUNCTION public.lucid_refresh_goals(p_uid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare g public.learning_goals; m jsonb; cur numeric;
begin
  if not exists (select 1 from public.learning_goals where owner_id = p_uid and status = 'active') then return; end if;
  m := public.lucid_learner_metrics(p_uid);
  for g in select * from public.learning_goals where owner_id = p_uid and status = 'active' loop
    cur := public.lucid_goal_current(p_uid, g, m);
    if g.target_type <> 'milestone' and coalesce(g.target_value, 0) > 0 and cur >= g.target_value then
      update public.learning_goals set progress = cur, status = 'completed', completed_at = now(), updated_at = now() where id = g.id;
    elsif cur is distinct from g.progress then
      update public.learning_goals set progress = cur, updated_at = now() where id = g.id;
    end if;
  end loop;
end $function$;
revoke all on function public.lucid_refresh_goals(p_uid uuid) from public, anon, authenticated;
grant execute on function public.lucid_refresh_goals(p_uid uuid) to service_role;
CREATE OR REPLACE FUNCTION public.mark_notifications_read(p_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare uid uuid := auth.uid(); n integer;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  update public.notifications set read_at = now()
   where user_id = uid and read_at is null and (p_ids is null or id = any(p_ids));
  get diagnostics n = row_count;
  return n;
end $function$;
revoke all on function public.mark_notifications_read(p_ids uuid[]) from public, anon, authenticated;
grant execute on function public.mark_notifications_read(p_ids uuid[]) to authenticated;
grant execute on function public.mark_notifications_read(p_ids uuid[]) to service_role;
CREATE OR REPLACE FUNCTION public.save_onboarding(p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare uid uuid := auth.uid(); v jsonb;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  update public.profiles set
    onboarding = coalesce(onboarding, '{}'::jsonb) || (coalesce(p_data, '{}'::jsonb) - 'display_name' - 'weekly_goal' - 'coaching_mode'),
    display_name = coalesce(nullif(left(trim(p_data->>'display_name'), 80), ''), display_name),
    weekly_goal = case when (p_data->>'weekly_goal') ~ '^[0-9]+$' then least(greatest((p_data->>'weekly_goal')::int, 30), 3000) else weekly_goal end,
    coaching_mode = case when lower(p_data->>'coaching_mode') in ('gentle', 'academic', 'casual', 'direct') then lower(p_data->>'coaching_mode') else coaching_mode end,
    updated_at = now()
  where id = uid returning onboarding into v;
  if p_data ? 'completed_at' then
    insert into public.learning_events(user_id, event_type, payload) values (uid, 'onboarding_completed', jsonb_build_object('purpose', p_data->'purpose'));
  end if;
  return v;
end $function$;
revoke all on function public.save_onboarding(p_data jsonb) from public, anon, authenticated;
grant execute on function public.save_onboarding(p_data jsonb) to authenticated;
grant execute on function public.save_onboarding(p_data jsonb) to service_role;

-- Triggers
drop trigger if exists trg_lucid_goal_change on public.learning_goals;
CREATE TRIGGER trg_lucid_goal_change AFTER INSERT OR UPDATE OF status ON public.learning_goals FOR EACH ROW EXECUTE FUNCTION lucid_on_goal_change();

commit;

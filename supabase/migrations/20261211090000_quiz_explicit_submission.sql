-- Explicit submission lifecycle for Practice Center quiz attempts.
-- Answers are persisted as the learner works; an attempt becomes completed only
-- when the learner presses Submit quiz. Each retry gets a distinct attempt key.

create or replace function public.record_lucid_quiz_answer(p_answer jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_quiz_id uuid := nullif(p_answer->>'quiz_id','')::uuid;
  v_attempt_id uuid := nullif(p_answer->>'attempt_id','')::uuid;
  v_attempt_key text := nullif(p_answer->>'attempt_key','');
  v_question_id uuid := nullif(p_answer->>'question_id','')::uuid;
  v_question public.questions%rowtype;
  v_attempt public.quiz_attempts%rowtype;
  v_selected text := left(coalesce(p_answer->>'selected_option',''),1000);
  v_skipped boolean := coalesce((p_answer->>'skipped')::boolean,false);
  v_correct_option text;
  v_is_correct boolean := false;
  v_total integer;
  v_answered integer;
  v_correct integer;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if v_quiz_id is null or v_question_id is null then raise exception 'quiz_id and question_id are required'; end if;
  if not exists(select 1 from public.quizzes z where z.id=v_quiz_id and z.owner_id=v_uid) then
    raise exception 'Quiz not found or not owned by this learner';
  end if;
  select * into v_question from public.questions q where q.id=v_question_id and q.quiz_id=v_quiz_id;
  if not found then raise exception 'Question does not belong to this quiz'; end if;

  if v_attempt_id is null then
    if v_attempt_key is not null then
      select * into v_attempt from public.quiz_attempts a
        where a.quiz_id=v_quiz_id and a.user_id=v_uid
          and a.result->>'client_attempt_key'=v_attempt_key for update;
      if found then v_attempt_id:=v_attempt.id; end if;
    end if;
    if v_attempt_id is null then
      insert into public.quiz_attempts(quiz_id,user_id,score,max_score,result)
      values(v_quiz_id,v_uid,0,(select count(*) from public.questions where quiz_id=v_quiz_id),
        jsonb_build_object('source','practice_center','status','in_progress','client_attempt_key',v_attempt_key))
      returning * into v_attempt;
      v_attempt_id := v_attempt.id;
    end if;
  else
    select * into v_attempt from public.quiz_attempts a
      where a.id=v_attempt_id and a.quiz_id=v_quiz_id and a.user_id=v_uid for update;
    if not found then raise exception 'Quiz attempt not found or not owned by this learner'; end if;
  end if;

  if v_attempt.completed_at is not null then
    raise exception 'This quiz attempt has already been submitted. Start a retry for a new attempt.';
  end if;

  v_correct_option := v_question.options->>((v_question.answer->>'answer_index')::integer);
  v_is_correct := not v_skipped and v_selected<>'' and v_selected=v_correct_option;

  if exists(select 1 from public.quiz_answers a where a.attempt_id=v_attempt_id and a.question_id=v_question_id) then
    update public.quiz_answers set
      answer=jsonb_build_object('selected_option',v_selected,'skipped',v_skipped),
      is_correct=v_is_correct,feedback=left(coalesce(p_answer->>'feedback',''),2000)
    where attempt_id=v_attempt_id and question_id=v_question_id;
  else
    insert into public.quiz_answers(attempt_id,question_id,answer,is_correct,feedback)
    values(v_attempt_id,v_question_id,jsonb_build_object('selected_option',v_selected,'skipped',v_skipped),
      v_is_correct,left(coalesce(p_answer->>'feedback',''),2000));
  end if;

  select count(*),count(*) filter(where a.is_correct is true)
    into v_answered,v_correct from public.quiz_answers a where a.attempt_id=v_attempt_id;
  select count(*) into v_total from public.questions where quiz_id=v_quiz_id;

  -- Deliberately remain in progress until submit_lucid_quiz_attempt is called.
  update public.quiz_attempts a set score=v_correct,max_score=v_total,completed_at=null,
    result=coalesce(a.result,'{}'::jsonb) || jsonb_build_object(
      'source','practice_center','status','in_progress','answered',v_answered,
      'question_count',v_total,'correct_count',v_correct,
      'accuracy',case when v_total>0 then round(v_correct::numeric/v_total*100) else 0 end,
      'resource_ids',coalesce(p_answer->'resource_ids','[]'::jsonb),
      'client_attempt_key',v_attempt_key)
  where a.id=v_attempt_id and a.user_id=v_uid;

  return jsonb_build_object('attempt_id',v_attempt_id,'completed',false,
    'is_correct',v_is_correct,'correct_count',v_correct,'answered_count',v_answered,
    'total_questions',v_total);
end;
$$;

create or replace function public.submit_lucid_quiz_attempt(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.quiz_attempts%rowtype;
  v_total integer;
  v_answered integer;
  v_correct integer;
  v_skipped integer;
  v_duration integer;
  v_accuracy numeric;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if p_attempt_id is null then raise exception 'attempt_id is required'; end if;

  select * into v_attempt from public.quiz_attempts a
    where a.id=p_attempt_id and a.user_id=v_uid for update;
  if not found then raise exception 'Quiz attempt not found or not owned by this learner'; end if;

  select count(*) into v_total from public.questions q where q.quiz_id=v_attempt.quiz_id;
  select count(*),count(*) filter(where a.is_correct is true),
         count(*) filter(where coalesce((a.answer->>'skipped')::boolean,false))
    into v_answered,v_correct,v_skipped
    from public.quiz_answers a where a.attempt_id=p_attempt_id;

  if v_total=0 then raise exception 'This quiz has no questions'; end if;
  if v_answered<v_total then
    raise exception 'Answer or skip every question before submitting (% of % saved)',v_answered,v_total;
  end if;

  v_duration:=greatest(0,extract(epoch from (coalesce(v_attempt.completed_at,now())-v_attempt.started_at))::integer);
  v_accuracy:=round(v_correct::numeric/v_total*100,1);

  update public.quiz_attempts set
    score=v_correct,max_score=v_total,skipped=(v_skipped>0),
    completed_at=coalesce(completed_at,now()),
    result=coalesce(result,'{}'::jsonb) || jsonb_build_object(
      'source','practice_center','status','completed','answered',v_answered,
      'question_count',v_total,'correct_count',v_correct,'accuracy',v_accuracy,
      'skipped_count',v_skipped,'duration_seconds',v_duration,
      'submitted_at',coalesce(result->'submitted_at',to_jsonb(now())))
  where id=p_attempt_id and user_id=v_uid;

  return jsonb_build_object('completed',true,'attempt_id',p_attempt_id,
    'correct_count',v_correct,'total_questions',v_total,'answered_count',v_answered,
    'skipped_count',v_skipped,'accuracy',v_accuracy,'duration_seconds',v_duration);
end;
$$;

revoke all on function public.record_lucid_quiz_answer(jsonb) from public, anon;
revoke all on function public.submit_lucid_quiz_attempt(uuid) from public, anon;
grant execute on function public.record_lucid_quiz_answer(jsonb) to authenticated;
grant execute on function public.submit_lucid_quiz_attempt(uuid) to authenticated;

create index if not exists idx_lucid_quiz_attempts_user_completed
  on public.quiz_attempts(user_id,completed_at desc)
  where completed_at is not null;

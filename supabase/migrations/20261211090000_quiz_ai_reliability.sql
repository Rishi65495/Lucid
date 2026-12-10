-- Reliable, atomic quiz persistence for Lucid Practice Center.
-- Quiz/question creation and answer/attempt recording execute in database transactions.
create or replace function public.save_lucid_quiz(p_quiz jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_quiz_id uuid;
  v_resource_id uuid;
  v_primary_resource_id uuid;
  v_catalogue_id uuid;
  v_resource_ids uuid[] := '{}'::uuid[];
  v_question jsonb;
  v_options jsonb;
  v_prompt text;
  v_concept_key text;
  v_normalized_key text;
  v_concept_id uuid;
  v_answer_index integer;
  v_order integer := 0;
  v_difficulty numeric;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if coalesce(jsonb_typeof(p_quiz->'questions'),'') <> 'array' then
    raise exception 'Quiz questions must be an array';
  end if;
  if jsonb_array_length(p_quiz->'questions') < 1 or jsonb_array_length(p_quiz->'questions') > 20 then
    raise exception 'Quiz must contain between 1 and 20 questions';
  end if;

  v_primary_resource_id := nullif(p_quiz->>'resource_id','')::uuid;
  v_catalogue_id := nullif(p_quiz->>'catalogue_id','')::uuid;
  select coalesce(array_agg(distinct value::uuid), '{}'::uuid[])
    into v_resource_ids
    from jsonb_array_elements_text(coalesce(p_quiz->'resource_ids','[]'::jsonb)) as t(value);
  if v_primary_resource_id is not null and not (v_primary_resource_id = any(v_resource_ids)) then
    v_resource_ids := array_append(v_resource_ids, v_primary_resource_id);
  end if;

  if cardinality(v_resource_ids) > 0 and (
    select count(*) from public.lucid_resources r
    where r.owner_id=v_uid and r.id=any(v_resource_ids)
  ) <> cardinality(v_resource_ids) then
    raise exception 'One or more selected resources are not owned by this learner';
  end if;
  if v_catalogue_id is not null and not exists (
    select 1 from public.catalogues c where c.id=v_catalogue_id and c.owner_id=v_uid
  ) then raise exception 'Selected catalogue is not owned by this learner'; end if;

  v_difficulty := case coalesce(p_quiz->>'difficulty','Balanced')
    when 'Easy' then 1 when 'Balanced' then 3 when 'Moderate' then 3
    when 'Hard' then 4 when 'Exam level' then 5 else 3 end;

  insert into public.quizzes(owner_id,resource_id,catalogue_id,quiz_type,title,difficulty,source_context)
  values(v_uid,v_primary_resource_id,v_catalogue_id,coalesce(nullif(p_quiz->>'quiz_type',''),'mcq'),
    coalesce(nullif(p_quiz->>'title',''),'Practice quiz'),
    coalesce(nullif(p_quiz->>'difficulty',''),'Balanced'),
    coalesce(p_quiz->'source_context','{}'::jsonb))
  returning id into v_quiz_id;

  for v_question in
    select value from jsonb_array_elements(p_quiz->'questions') with ordinality as q(value,ord) order by ord
  loop
    v_prompt := trim(coalesce(v_question->>'prompt',''));
    v_options := v_question->'options';
    begin
      v_answer_index := (v_question->>'answer_index')::integer;
    exception when others then
      raise exception 'Question % has an invalid answer index',v_order+1;
    end;
    if v_prompt='' or coalesce(jsonb_typeof(v_options),'') <> 'array' or v_answer_index is null then
      raise exception 'Question % failed validation',v_order+1;
    end if;
    if jsonb_array_length(v_options)<2 or jsonb_array_length(v_options)>6
      or v_answer_index<0 or v_answer_index>=jsonb_array_length(v_options)
      or exists(select 1 from jsonb_array_elements_text(v_options) as opt(value) where trim(value)='') then
      raise exception 'Question % failed validation',v_order+1;
    end if;

    v_concept_id := null;
    v_concept_key := trim(coalesce(v_question->>'concept_key',''));
    if v_concept_key<>'' then
      v_normalized_key := left(trim(both '-' from regexp_replace(lower(v_concept_key),'[^a-z0-9]+','-','g')),100);
      if v_normalized_key<>'' then
        insert into public.concepts(title,normalized_key)
        values(left(v_concept_key,180),v_normalized_key)
        on conflict(normalized_key) do update set title=excluded.title
        returning id into v_concept_id;
        foreach v_resource_id in array v_resource_ids loop
          insert into public.concept_resources(concept_id,resource_id,evidence)
          values(v_concept_id,v_resource_id,jsonb_build_object('source_title',p_quiz->'source_context'->>'source_title','quiz_id',v_quiz_id))
          on conflict(concept_id,resource_id) do update
            set evidence=public.concept_resources.evidence || excluded.evidence;
        end loop;
      end if;
    end if;

    insert into public.questions(quiz_id,question_type,prompt,options,answer,explanation,difficulty,concept_id,order_index)
    values(v_quiz_id,coalesce(nullif(v_question->>'type',''),coalesce(p_quiz->>'quiz_type','mcq')),
      v_prompt,v_options,jsonb_build_object('answer_index',v_answer_index),
      coalesce(v_question->>'explanation',''),v_difficulty,v_concept_id,v_order);
    v_order := v_order+1;
  end loop;
  return v_quiz_id;
end;
$$;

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
  v_completed boolean;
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
  v_completed := v_answered>=v_total;
  update public.quiz_attempts a set score=v_correct,max_score=v_total,
    completed_at=case when v_completed then coalesce(a.completed_at,now()) else null end,
    result=jsonb_build_object('source','practice_center',
      'status',case when v_completed then 'completed' else 'in_progress' end,
      'answered',v_answered,'question_count',v_total,'correct_count',v_correct,
      'accuracy',case when v_total>0 then round(v_correct::numeric/v_total*100) else 0 end,
      'resource_ids',coalesce(p_answer->'resource_ids','[]'::jsonb),
      'client_attempt_key',v_attempt_key,
      'submitted_at',case when v_completed then to_jsonb(now()) else 'null'::jsonb end)
  where a.id=v_attempt_id and a.user_id=v_uid;

  return jsonb_build_object('attempt_id',v_attempt_id,'completed',v_completed,
    'is_correct',v_is_correct,'correct_count',v_correct,'answered_count',v_answered,
    'total_questions',v_total);
end;
$$;

revoke all on function public.save_lucid_quiz(jsonb) from public, anon;
revoke all on function public.record_lucid_quiz_answer(jsonb) from public, anon;
grant execute on function public.save_lucid_quiz(jsonb) to authenticated;
grant execute on function public.record_lucid_quiz_answer(jsonb) to authenticated;

create unique index if not exists idx_lucid_quiz_attempt_idempotency
  on public.quiz_attempts(user_id,quiz_id,(result->>'client_attempt_key'))
  where result ? 'client_attempt_key' and result->>'client_attempt_key' is not null;

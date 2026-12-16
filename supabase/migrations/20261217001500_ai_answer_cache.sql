-- Lucid 2026-12-17 (items 7+8): saved AI answers and quizzes per resource/page. Additive only.
-- Rollback: drop function if exists public.match_ai_answer(uuid,text,real); drop table if exists public.ai_answer_cache;
--           drop function if exists public.ai_answer_cache_norm(); drop function if exists public.lucid_norm_question(text);  (pg_trgm can stay)
create extension if not exists pg_trgm with schema extensions;

create table if not exists public.ai_answer_cache (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  resource_id uuid references public.lucid_resources(id) on delete cascade,
  kind text not null check (kind in ('answer','quiz')),
  page_from int check (page_from is null or page_from >= 1),
  page_to int check (page_to is null or page_to >= page_from),
  question_norm text not null default '',
  question text not null default '',
  payload jsonb not null default '{}'::jsonb,   -- answer: {"text": "..."}; quiz: {"questions":[{prompt,options[4],answer_index,explanation,concept_key}]}
  source text not null default 'ai' check (source in ('ai','seed')),
  created_at timestamptz not null default now()
);
create index if not exists ai_answer_cache_lookup on public.ai_answer_cache (user_id, resource_id, kind, page_from, page_to);
create index if not exists ai_answer_cache_trgm on public.ai_answer_cache using gin (question_norm extensions.gin_trgm_ops);

create or replace function public.lucid_norm_question(p_question text) returns text
language sql immutable set search_path = public as $$ select trim(regexp_replace(regexp_replace(lower(coalesce(p_question,'')), '[^a-z0-9\u0900-\u097f]+', ' ', 'g'), '\s+', ' ', 'g')) $$;
create or replace function public.ai_answer_cache_norm() returns trigger
language plpgsql set search_path = public as $$ begin new.question_norm := public.lucid_norm_question(new.question); return new; end $$;
drop trigger if exists ai_answer_cache_norm on public.ai_answer_cache;
create trigger ai_answer_cache_norm before insert or update of question on public.ai_answer_cache for each row execute function public.ai_answer_cache_norm();

alter table public.ai_answer_cache enable row level security;
drop policy if exists ai_answer_cache_select on public.ai_answer_cache;
drop policy if exists ai_answer_cache_insert on public.ai_answer_cache;
drop policy if exists ai_answer_cache_delete on public.ai_answer_cache;
create policy ai_answer_cache_select on public.ai_answer_cache for select to authenticated using (user_id = auth.uid());
create policy ai_answer_cache_insert on public.ai_answer_cache for insert to authenticated with check (user_id = auth.uid());
create policy ai_answer_cache_delete on public.ai_answer_cache for delete to authenticated using (user_id = auth.uid());
grant select, insert, delete on public.ai_answer_cache to authenticated;

-- Best saved answer for a question on a resource (caller's own rows only; security invoker => RLS applies).
create or replace function public.match_ai_answer(p_resource uuid, p_question text, p_min real default 0.8)
returns table (id uuid, question text, payload jsonb, similarity real, created_at timestamptz)
language sql stable security invoker set search_path = public, extensions as $$
  with q as (select public.lucid_norm_question(p_question) as n)
  select c.id, c.question, c.payload,
         greatest(extensions.similarity(c.question_norm, q.n), case when c.question_norm = q.n then 1 else 0 end)::real as sim,
         c.created_at
  from public.ai_answer_cache c, q
  where c.user_id = auth.uid() and c.kind = 'answer'
    and c.resource_id is not distinct from p_resource
    and (extensions.similarity(c.question_norm, q.n) >= p_min or c.question_norm = q.n)
  order by sim desc, c.created_at desc
  limit 1;
$$;
grant execute on function public.match_ai_answer(uuid, text, real) to authenticated;

-- Study Rooms (simple) — 2026-12-16
-- Additive only. Two new tables that are reachable ONLY through the
-- SECURITY DEFINER functions below (RLS on, no policies), plus functions
-- that check room membership on every call. Existing tables/policies untouched.

create table if not exists public.room_presence (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_tag text not null default '',
  studying boolean not null default false,
  studying_since timestamptz,
  last_seen timestamptz not null default now(),
  primary key (room_id, user_id)
);
alter table public.room_presence enable row level security;

create table if not exists public.room_chat_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists room_chat_messages_room_idx on public.room_chat_messages(room_id, created_at desc);
alter table public.room_chat_messages enable row level security;
revoke all on public.room_presence, public.room_chat_messages from anon, authenticated;

create or replace function public.lucid_is_room_member(p_room uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.room_members m where m.room_id = p_room and m.user_id = auth.uid() and m.status = 'active');
$$;

create or replace function public.create_study_room(p_name text, p_tag text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_code text; v_room uuid; v_name text := left(btrim(coalesce(p_name,'')),80); v_tag text := left(btrim(coalesce(p_tag,'')),60);
begin
  if v_uid is null then raise exception 'Sign in first.'; end if;
  if v_name = '' then raise exception 'Give the room a name.'; end if;
  if (select count(*) from public.rooms where created_by = v_uid and created_at > now() - interval '1 day') >= 20 then raise exception 'Too many rooms created today.'; end if;
  loop
    v_code := upper(substr(translate(md5(gen_random_uuid()::text || clock_timestamp()::text),'01','XY'),1,6));
    exit when not exists(select 1 from public.rooms where room_code = v_code);
  end loop;
  insert into public.rooms(name, room_code, created_by, objective, description, default_mode, visibility)
    values (v_name, v_code, v_uid, v_tag, 'Lucid study room', 'parallel', 'code') returning id into v_room;
  insert into public.room_members(room_id, user_id, role, status, current_mode) values (v_room, v_uid, 'host', 'active', 'parallel');
  insert into public.room_presence(room_id, user_id, goal_tag) values (v_room, v_uid, v_tag);
  return jsonb_build_object('id', v_room, 'code', v_code, 'name', v_name, 'tag', v_tag);
end $$;

create or replace function public.join_study_room(p_code text, p_tag text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); r public.rooms; v_tag text := left(btrim(coalesce(p_tag,'')),60);
begin
  if v_uid is null then raise exception 'Sign in first.'; end if;
  select * into r from public.rooms where room_code = upper(btrim(coalesce(p_code,'')));
  if r.id is null then raise exception 'No room with that code.'; end if;
  if (select count(*) from public.room_members where room_id = r.id and status = 'active' and user_id <> v_uid) >= r.max_members then raise exception 'This room is full.'; end if;
  insert into public.room_members(room_id, user_id, role, status, current_mode) values (r.id, v_uid, 'learner', 'active', 'parallel')
    on conflict (room_id, user_id) do update set status = 'active';
  insert into public.room_presence(room_id, user_id, goal_tag) values (r.id, v_uid, coalesce(nullif(v_tag,''), r.objective, ''))
    on conflict (room_id, user_id) do update set goal_tag = coalesce(nullif(excluded.goal_tag,''), public.room_presence.goal_tag), last_seen = now();
  return jsonb_build_object('id', r.id, 'code', r.room_code, 'name', r.name, 'tag', r.objective);
end $$;

create or replace function public.my_study_rooms()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'joined_at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', r.id, 'name', r.name, 'code', r.room_code, 'tag', r.objective, 'is_host', r.created_by = auth.uid(), 'joined_at', m.joined_at,
      'members', (select count(*) from public.room_members mm where mm.room_id = r.id and mm.status = 'active'),
      'studying', (select count(*) from public.room_presence p where p.room_id = r.id and p.studying and p.last_seen > now() - interval '60 seconds')) x
    from public.room_members m join public.rooms r on r.id = m.room_id
    where m.user_id = auth.uid() and m.status = 'active') s;
$$;

create or replace function public.study_room_state(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r public.rooms;
begin
  if not public.lucid_is_room_member(p_room) then raise exception 'You are not a member of this room.'; end if;
  select * into r from public.rooms where id = p_room;
  return jsonb_build_object(
    'id', r.id, 'name', r.name, 'code', r.room_code, 'tag', r.objective, 'focus_minutes', r.focus_minutes, 'is_host', r.created_by = auth.uid(), 'now', now(),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'me', m.user_id = auth.uid(), 'host', m.role = 'host',
        'name', coalesce(nullif(pr.display_name,''), 'Learner'), 'tag', coalesce(p.goal_tag,''),
        'studying', coalesce(p.studying and p.last_seen > now() - interval '60 seconds', false),
        'online', coalesce(p.last_seen > now() - interval '60 seconds', false),
        'since', p.studying_since, 'last_seen', p.last_seen)
        order by (coalesce(p.studying and p.last_seen > now() - interval '60 seconds', false)) desc, m.joined_at), '[]'::jsonb)
      from public.room_members m left join public.room_presence p on p.room_id = m.room_id and p.user_id = m.user_id
      left join public.profiles pr on pr.id = m.user_id
      where m.room_id = p_room and m.status = 'active'),
    'chat', (select coalesce(jsonb_agg(c order by (c->>'id')::bigint), '[]'::jsonb) from (
      select jsonb_build_object('id', c.id, 'me', c.user_id = auth.uid(), 'name', coalesce(nullif(pr.display_name,''), 'Learner'), 'body', c.body, 'at', c.created_at) c
      from public.room_chat_messages c left join public.profiles pr on pr.id = c.user_id
      where c.room_id = p_room order by c.id desc limit 50) z));
end $$;

create or replace function public.study_room_heartbeat(p_room uuid, p_studying boolean, p_tag text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if not public.lucid_is_room_member(p_room) then raise exception 'You are not a member of this room.'; end if;
  insert into public.room_presence(room_id, user_id, goal_tag, studying, studying_since, last_seen)
    values (p_room, v_uid, left(btrim(coalesce(p_tag,'')),60), coalesce(p_studying,false), case when p_studying then now() end, now())
  on conflict (room_id, user_id) do update set
    studying = coalesce(p_studying, false),
    studying_since = case when coalesce(p_studying,false) then coalesce(case when public.room_presence.studying then public.room_presence.studying_since end, now()) else null end,
    goal_tag = case when p_tag is null then public.room_presence.goal_tag else left(btrim(p_tag),60) end,
    last_seen = now();
end $$;

create or replace function public.study_room_send(p_room uuid, p_body text)
returns void language plpgsql security definer set search_path = public as $$
declare v_body text := left(btrim(coalesce(p_body,'')),500);
begin
  if not public.lucid_is_room_member(p_room) then raise exception 'You are not a member of this room.'; end if;
  if v_body = '' then return; end if;
  if (select count(*) from public.room_chat_messages where user_id = auth.uid() and created_at > now() - interval '1 minute') >= 20 then raise exception 'Slow down a little.'; end if;
  insert into public.room_chat_messages(room_id, user_id, body) values (p_room, auth.uid(), v_body);
end $$;

create or replace function public.leave_study_room(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.room_members set status = 'left' where room_id = p_room and user_id = auth.uid();
  delete from public.room_presence where room_id = p_room and user_id = auth.uid();
end $$;

revoke all on function public.lucid_is_room_member(uuid), public.create_study_room(text,text), public.join_study_room(text,text),
  public.my_study_rooms(), public.study_room_state(uuid), public.study_room_heartbeat(uuid,boolean,text),
  public.study_room_send(uuid,text), public.leave_study_room(uuid) from public, anon;
grant execute on function public.create_study_room(text,text), public.join_study_room(text,text),
  public.my_study_rooms(), public.study_room_state(uuid), public.study_room_heartbeat(uuid,boolean,text),
  public.study_room_send(uuid,text), public.leave_study_room(uuid) to authenticated;

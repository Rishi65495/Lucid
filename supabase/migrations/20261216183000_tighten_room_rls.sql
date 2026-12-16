-- Lucid: tighten Study Room RLS (2026-12-16). Policy-only change; no data touched.
begin;

create or replace function public.lucid_is_room_owner(p_room uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.rooms r where r.id = p_room and r.created_by = auth.uid());
$$;
revoke all on function public.lucid_is_room_owner(uuid) from public, anon;
grant execute on function public.lucid_is_room_owner(uuid) to authenticated;

-- rooms: no longer world-readable (codes were enumerable, even signed out)
drop policy if exists "Anyone view rooms" on public.rooms;
create policy "rooms_select_member_or_owner" on public.rooms for select to authenticated
  using (created_by = (select auth.uid()) or public.lucid_is_room_member(id));

-- room_members: members see fellow members; no self-insert into arbitrary rooms
drop policy if exists "lucid room members own" on public.room_members;
create policy "room_members_select" on public.room_members for select to authenticated
  using (user_id = (select auth.uid()) or public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id));
create policy "room_members_insert_owner_self" on public.room_members for insert to authenticated
  with check (user_id = (select auth.uid()) and public.lucid_is_room_owner(room_id));
create policy "room_members_update_owner" on public.room_members for update to authenticated
  using (public.lucid_is_room_owner(room_id)) with check (public.lucid_is_room_owner(room_id));
create policy "room_members_delete_self_or_owner" on public.room_members for delete to authenticated
  using (user_id = (select auth.uid()) or public.lucid_is_room_owner(room_id));

-- room_sessions: old policy compared rm.room_id = rm.room_id (always true) -> cross-room reads
drop policy if exists "lucid room sessions member" on public.room_sessions;
create policy "room_sessions_select_member" on public.room_sessions for select to authenticated using (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id));
create policy "room_sessions_insert_member" on public.room_sessions for insert to authenticated with check (started_by = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id)));
create policy "room_sessions_update_own_or_owner" on public.room_sessions for update to authenticated
  using ((started_by = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id))) or public.lucid_is_room_owner(room_id))
  with check ((started_by = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id))) or public.lucid_is_room_owner(room_id));
create policy "room_sessions_delete_own_or_owner" on public.room_sessions for delete to authenticated
  using (started_by = (select auth.uid()) or public.lucid_is_room_owner(room_id));

-- room_events: old policy compared rm.room_id = rm.room_id (always true) -> cross-room reads
drop policy if exists "lucid room events member" on public.room_events;
create policy "room_events_select_member" on public.room_events for select to authenticated using (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id));
create policy "room_events_insert_member" on public.room_events for insert to authenticated with check (user_id = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id)));
create policy "room_events_update_own_or_owner" on public.room_events for update to authenticated
  using ((user_id = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id))) or public.lucid_is_room_owner(room_id))
  with check ((user_id = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id))) or public.lucid_is_room_owner(room_id));
create policy "room_events_delete_own_or_owner" on public.room_events for delete to authenticated
  using (user_id = (select auth.uid()) or public.lucid_is_room_owner(room_id));

-- room_discussions: old policy compared rm.room_id = rm.room_id (always true) -> cross-room reads
drop policy if exists "lucid room discussions member" on public.room_discussions;
create policy "room_discussions_select_member" on public.room_discussions for select to authenticated using (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id));
create policy "room_discussions_insert_member" on public.room_discussions for insert to authenticated with check (started_by = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id)));
create policy "room_discussions_update_own_or_owner" on public.room_discussions for update to authenticated
  using ((started_by = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id))) or public.lucid_is_room_owner(room_id))
  with check ((started_by = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id))) or public.lucid_is_room_owner(room_id));
create policy "room_discussions_delete_own_or_owner" on public.room_discussions for delete to authenticated
  using (started_by = (select auth.uid()) or public.lucid_is_room_owner(room_id));

-- room_tests: old policy compared rm.room_id = rm.room_id (always true) -> cross-room reads
drop policy if exists "lucid room tests member" on public.room_tests;
create policy "room_tests_select_member" on public.room_tests for select to authenticated using (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id));
create policy "room_tests_insert_member" on public.room_tests for insert to authenticated with check (created_by = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id)));
create policy "room_tests_update_own_or_owner" on public.room_tests for update to authenticated
  using ((created_by = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id))) or public.lucid_is_room_owner(room_id))
  with check ((created_by = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id))) or public.lucid_is_room_owner(room_id));
create policy "room_tests_delete_own_or_owner" on public.room_tests for delete to authenticated
  using (created_by = (select auth.uid()) or public.lucid_is_room_owner(room_id));

-- room_knowledge: old policy compared rm.room_id = rm.room_id (always true) -> cross-room reads
drop policy if exists "room knowledge member" on public.room_knowledge;
create policy "room_knowledge_select_member" on public.room_knowledge for select to authenticated using (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id));
create policy "room_knowledge_insert_member" on public.room_knowledge for insert to authenticated with check (created_by = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id)));
create policy "room_knowledge_update_own_or_owner" on public.room_knowledge for update to authenticated
  using ((created_by = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id))) or public.lucid_is_room_owner(room_id))
  with check ((created_by = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id))) or public.lucid_is_room_owner(room_id));
create policy "room_knowledge_delete_own_or_owner" on public.room_knowledge for delete to authenticated
  using (created_by = (select auth.uid()) or public.lucid_is_room_owner(room_id));

-- room_shared_resources: old policy compared rm.room_id = rm.room_id (always true) -> cross-room reads
drop policy if exists "room shared resources member" on public.room_shared_resources;
create policy "room_shared_resources_select_member" on public.room_shared_resources for select to authenticated using (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id));
create policy "room_shared_resources_insert_member" on public.room_shared_resources for insert to authenticated with check (added_by = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id)));
create policy "room_shared_resources_update_own_or_owner" on public.room_shared_resources for update to authenticated
  using ((added_by = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id))) or public.lucid_is_room_owner(room_id))
  with check ((added_by = (select auth.uid()) and (public.lucid_is_room_member(room_id) or public.lucid_is_room_owner(room_id))) or public.lucid_is_room_owner(room_id));
create policy "room_shared_resources_delete_own_or_owner" on public.room_shared_resources for delete to authenticated
  using (added_by = (select auth.uid()) or public.lucid_is_room_owner(room_id));

-- room_discussion_messages: scoped through the discussion's room
drop policy if exists "lucid discussion messages member" on public.room_discussion_messages;
create policy "room_discussion_messages_select" on public.room_discussion_messages for select to authenticated
  using (exists(select 1 from public.room_discussions d where d.id = discussion_id
    and (public.lucid_is_room_member(d.room_id) or public.lucid_is_room_owner(d.room_id))));
create policy "room_discussion_messages_insert" on public.room_discussion_messages for insert to authenticated
  with check (user_id = (select auth.uid()) and exists(select 1 from public.room_discussions d
    where d.id = discussion_id and public.lucid_is_room_member(d.room_id)));
create policy "room_discussion_messages_update_own" on public.room_discussion_messages for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "room_discussion_messages_delete_own" on public.room_discussion_messages for delete to authenticated
  using (user_id = (select auth.uid()));

-- room_test_attempts: own rows only, and only for tests in a room you belong to
drop policy if exists "lucid room test attempts own" on public.room_test_attempts;
create policy "room_test_attempts_select_own" on public.room_test_attempts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "room_test_attempts_insert_own_member" on public.room_test_attempts for insert to authenticated
  with check (user_id = (select auth.uid()) and exists(select 1 from public.room_tests rt
    where rt.id = room_test_id and public.lucid_is_room_member(rt.room_id)));
create policy "room_test_attempts_update_own" on public.room_test_attempts for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "room_test_attempts_delete_own" on public.room_test_attempts for delete to authenticated
  using (user_id = (select auth.uid()));

commit;

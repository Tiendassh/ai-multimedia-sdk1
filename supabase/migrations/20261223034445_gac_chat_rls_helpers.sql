-- Tighten membership checks without recursive RLS policy evaluation.
create or replace function public.gac_is_chat_member(p_room_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.gac_chat_members m
    where m.room_id = p_room_id
      and m.user_id = auth.uid()
  );
$$;

create or replace function public.gac_is_chat_room_owner(p_room_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.gac_chat_rooms r
    where r.id = p_room_id
      and r.created_by = auth.uid()
  );
$$;

revoke all on function public.gac_is_chat_member(text) from public, anon;
revoke all on function public.gac_is_chat_room_owner(text) from public, anon;
grant execute on function public.gac_is_chat_member(text) to authenticated;
grant execute on function public.gac_is_chat_room_owner(text) to authenticated;

drop policy if exists gac_chat_rooms_select_member on public.gac_chat_rooms;
create policy gac_chat_rooms_select_member on public.gac_chat_rooms for select to authenticated
using (public.gac_is_chat_member(id));

drop policy if exists gac_chat_members_select_room on public.gac_chat_members;
create policy gac_chat_members_select_room on public.gac_chat_members for select to authenticated
using (user_id = (select auth.uid()) or public.gac_is_chat_member(room_id));

drop policy if exists gac_chat_members_insert_owner on public.gac_chat_members;
create policy gac_chat_members_insert_owner on public.gac_chat_members for insert to authenticated
with check (user_id = (select auth.uid()) and public.gac_is_chat_room_owner(room_id));

drop policy if exists gac_chat_messages_select_member on public.gac_chat_messages;
create policy gac_chat_messages_select_member on public.gac_chat_messages for select to authenticated
using (public.gac_is_chat_member(room_id));

drop policy if exists gac_chat_messages_insert_member on public.gac_chat_messages;
create policy gac_chat_messages_insert_member on public.gac_chat_messages for insert to authenticated
with check (user_id = (select auth.uid()) and public.gac_is_chat_member(room_id));

drop policy if exists gac_chat_presence_select_members on public.gac_chat_presence;
create policy gac_chat_presence_select_members on public.gac_chat_presence for select to authenticated
using (public.gac_is_chat_member(room_id));

drop policy if exists gac_chat_presence_insert_self on public.gac_chat_presence;
create policy gac_chat_presence_insert_self on public.gac_chat_presence for insert to authenticated
with check (user_id = (select auth.uid()) and public.gac_is_chat_member(room_id));

drop policy if exists gac_chat_media_read_members on storage.objects;
create policy gac_chat_media_read_members on storage.objects for select to authenticated
using (bucket_id = 'gac-chat-media' and public.gac_is_chat_member((storage.foldername(name))[1]));

drop policy if exists gac_chat_media_insert_members on storage.objects;
create policy gac_chat_media_insert_members on storage.objects for insert to authenticated
with check (bucket_id = 'gac-chat-media' and public.gac_is_chat_member((storage.foldername(name))[1]));

-- Keep SECURITY DEFINER helpers out of the exposed public API schema.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.gac_is_chat_member(p_room_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.gac_chat_members m
    where m.room_id = p_room_id and m.user_id = auth.uid()
  );
$$;

create or replace function private.gac_is_chat_room_owner(p_room_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.gac_chat_rooms r
    where r.id = p_room_id and r.created_by = auth.uid()
  );
$$;

create or replace function private.gac_join_chat_room(p_room_id text)
returns table(room_id text, room_name text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if p_room_id is null or length(trim(p_room_id)) <> 6 then raise exception 'Invalid room code'; end if;
  if not exists (
    select 1 from public.gac_chat_rooms r where r.id = upper(trim(p_room_id))
  ) then raise exception 'Room not found'; end if;

  insert into public.gac_chat_members(room_id, user_id, username, role)
  values (upper(trim(p_room_id)), v_uid, 'Guest', 'member')
  on conflict (room_id, user_id) do nothing;

  return query
    select r.id, r.name, r.created_at
    from public.gac_chat_rooms r
    where r.id = upper(trim(p_room_id));
end;
$$;

revoke all on function private.gac_is_chat_member(text) from public, anon;
revoke all on function private.gac_is_chat_room_owner(text) from public, anon;
revoke all on function private.gac_join_chat_room(text) from public, anon;
grant execute on function private.gac_is_chat_member(text) to authenticated;
grant execute on function private.gac_is_chat_room_owner(text) to authenticated;
grant execute on function private.gac_join_chat_room(text) to authenticated;

drop policy if exists gac_chat_rooms_select_member on public.gac_chat_rooms;
create policy gac_chat_rooms_select_member on public.gac_chat_rooms for select to authenticated
using (private.gac_is_chat_member(id));

drop policy if exists gac_chat_members_select_room on public.gac_chat_members;
create policy gac_chat_members_select_room on public.gac_chat_members for select to authenticated
using (user_id = (select auth.uid()) or private.gac_is_chat_member(room_id));

drop policy if exists gac_chat_members_insert_owner on public.gac_chat_members;
create policy gac_chat_members_insert_owner on public.gac_chat_members for insert to authenticated
with check (user_id = (select auth.uid()) and private.gac_is_chat_room_owner(room_id));

drop policy if exists gac_chat_messages_select_member on public.gac_chat_messages;
create policy gac_chat_messages_select_member on public.gac_chat_messages for select to authenticated
using (private.gac_is_chat_member(room_id));

drop policy if exists gac_chat_messages_insert_member on public.gac_chat_messages;
create policy gac_chat_messages_insert_member on public.gac_chat_messages for insert to authenticated
with check (user_id = (select auth.uid()) and private.gac_is_chat_member(room_id));

drop policy if exists gac_chat_presence_select_members on public.gac_chat_presence;
create policy gac_chat_presence_select_members on public.gac_chat_presence for select to authenticated
using (private.gac_is_chat_member(room_id));

drop policy if exists gac_chat_presence_insert_self on public.gac_chat_presence;
create policy gac_chat_presence_insert_self on public.gac_chat_presence for insert to authenticated
with check (user_id = (select auth.uid()) and private.gac_is_chat_member(room_id));

drop policy if exists gac_chat_media_read_members on storage.objects;
create policy gac_chat_media_read_members on storage.objects for select to authenticated
using (bucket_id = 'gac-chat-media' and private.gac_is_chat_member((storage.foldername(name))[1]));

drop policy if exists gac_chat_media_insert_members on storage.objects;
create policy gac_chat_media_insert_members on storage.objects for insert to authenticated
with check (bucket_id = 'gac-chat-media' and private.gac_is_chat_member((storage.foldername(name))[1]));

drop function if exists public.gac_is_chat_member(text);
drop function if exists public.gac_is_chat_room_owner(text);
drop function if exists public.gac_join_chat_room(text);

create function public.gac_join_chat_room(p_room_id text)
returns table(room_id text, room_name text, created_at timestamptz)
language sql
security invoker
set search_path = ''
as $$
  select * from private.gac_join_chat_room(p_room_id);
$$;
revoke all on function public.gac_join_chat_room(text) from public, anon;
grant execute on function public.gac_join_chat_room(text) to authenticated;

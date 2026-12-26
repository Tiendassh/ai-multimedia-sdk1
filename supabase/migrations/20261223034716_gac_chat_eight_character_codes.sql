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
  if p_room_id is null or length(trim(p_room_id)) <> 8 then raise exception 'Invalid room code'; end if;
  if not exists (select 1 from public.gac_chat_rooms r where r.id = upper(trim(p_room_id))) then
    raise exception 'Room not found';
  end if;
  insert into public.gac_chat_members(room_id, user_id, username, role)
  values (upper(trim(p_room_id)), v_uid, 'Guest', 'member')
  on conflict (room_id, user_id) do nothing;
  return query select r.id, r.name, r.created_at
  from public.gac_chat_rooms r where r.id = upper(trim(p_room_id));
end;
$$;

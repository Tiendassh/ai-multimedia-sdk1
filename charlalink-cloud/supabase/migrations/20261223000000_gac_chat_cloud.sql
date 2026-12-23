-- GUSTY / CharlaLink cloud persistence. Additive migration; leaves existing GAC tables untouched.
create table if not exists public.gac_chat_rooms (
  id text primary key,
  name text not null default 'Sala sin nombre',
  created_by uuid not null references auth.users(id) on delete cascade,
  is_forum boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.gac_chat_members (
  room_id text not null references public.gac_chat_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  username text not null,
  user_color text not null default '#e74c3c',
  role text not null default 'member' check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.gac_chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.gac_chat_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  username text not null,
  user_color text not null default '#e74c3c',
  message_type text not null default 'text' check (message_type in ('text','voice','file','system')),
  content text,
  file_url text,
  file_name text,
  file_size bigint,
  file_type text,
  audio_duration integer,
  created_at timestamptz not null default now()
);

create table if not exists public.gac_chat_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  avatar text not null default '😀',
  bio text not null default '',
  status text not null default 'online',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.gac_chat_forums (
  id text primary key,
  room_id text not null unique references public.gac_chat_rooms(id) on delete cascade,
  name text not null,
  description text not null default '',
  category text not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_by_name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.gac_chat_presence (
  socket_id text primary key,
  room_id text not null references public.gac_chat_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  username text not null,
  user_color text not null default '#e74c3c',
  is_online boolean not null default true,
  last_seen timestamptz not null default now()
);

create index if not exists gac_chat_messages_room_created_idx on public.gac_chat_messages(room_id, created_at desc);
create index if not exists gac_chat_members_user_idx on public.gac_chat_members(user_id);
create index if not exists gac_chat_presence_room_online_idx on public.gac_chat_presence(room_id, is_online);
create index if not exists gac_chat_forums_category_idx on public.gac_chat_forums(category, created_at desc);

alter table public.gac_chat_rooms enable row level security;
alter table public.gac_chat_members enable row level security;
alter table public.gac_chat_messages enable row level security;
alter table public.gac_chat_profiles enable row level security;
alter table public.gac_chat_forums enable row level security;
alter table public.gac_chat_presence enable row level security;

revoke all on public.gac_chat_rooms, public.gac_chat_members, public.gac_chat_messages,
  public.gac_chat_profiles, public.gac_chat_forums, public.gac_chat_presence from anon, authenticated;
grant select, insert, update on public.gac_chat_rooms to authenticated;
grant select, insert, update on public.gac_chat_members to authenticated;
grant select, insert, update, delete on public.gac_chat_messages to authenticated;
grant select, insert, update on public.gac_chat_profiles to authenticated;
grant select, insert, update on public.gac_chat_forums to authenticated;
grant select, insert, update on public.gac_chat_presence to authenticated;

drop policy if exists gac_chat_rooms_select_member on public.gac_chat_rooms;
create policy gac_chat_rooms_select_member on public.gac_chat_rooms for select to authenticated
using (exists (select 1 from public.gac_chat_members m where m.room_id = id and m.user_id = (select auth.uid())));
drop policy if exists gac_chat_rooms_insert_owner on public.gac_chat_rooms;
create policy gac_chat_rooms_insert_owner on public.gac_chat_rooms for insert to authenticated
with check (created_by = (select auth.uid()));
drop policy if exists gac_chat_rooms_update_owner on public.gac_chat_rooms;
create policy gac_chat_rooms_update_owner on public.gac_chat_rooms for update to authenticated
using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));

drop policy if exists gac_chat_members_select_room on public.gac_chat_members;
create policy gac_chat_members_select_room on public.gac_chat_members for select to authenticated
using (user_id = (select auth.uid()) or exists (
  select 1 from public.gac_chat_members mine where mine.room_id = room_id and mine.user_id = (select auth.uid())
));
drop policy if exists gac_chat_members_insert_owner on public.gac_chat_members;
create policy gac_chat_members_insert_owner on public.gac_chat_members for insert to authenticated
with check (user_id = (select auth.uid()) and exists (
  select 1 from public.gac_chat_rooms r where r.id = room_id and r.created_by = (select auth.uid())
));
drop policy if exists gac_chat_members_update_self on public.gac_chat_members;
create policy gac_chat_members_update_self on public.gac_chat_members for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists gac_chat_messages_select_member on public.gac_chat_messages;
create policy gac_chat_messages_select_member on public.gac_chat_messages for select to authenticated
using (exists (select 1 from public.gac_chat_members m where m.room_id = room_id and m.user_id = (select auth.uid())));
drop policy if exists gac_chat_messages_insert_member on public.gac_chat_messages;
create policy gac_chat_messages_insert_member on public.gac_chat_messages for insert to authenticated
with check (user_id = (select auth.uid()) and exists (
  select 1 from public.gac_chat_members m where m.room_id = room_id and m.user_id = (select auth.uid())
));
drop policy if exists gac_chat_messages_update_self on public.gac_chat_messages;
create policy gac_chat_messages_update_self on public.gac_chat_messages for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists gac_chat_messages_delete_self on public.gac_chat_messages;
create policy gac_chat_messages_delete_self on public.gac_chat_messages for delete to authenticated
using (user_id = (select auth.uid()));

drop policy if exists gac_chat_profiles_select_authenticated on public.gac_chat_profiles;
create policy gac_chat_profiles_select_authenticated on public.gac_chat_profiles for select to authenticated using (true);
drop policy if exists gac_chat_profiles_insert_self on public.gac_chat_profiles;
create policy gac_chat_profiles_insert_self on public.gac_chat_profiles for insert to authenticated
with check (user_id = (select auth.uid()));
drop policy if exists gac_chat_profiles_update_self on public.gac_chat_profiles;
create policy gac_chat_profiles_update_self on public.gac_chat_profiles for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists gac_chat_forums_select_authenticated on public.gac_chat_forums;
create policy gac_chat_forums_select_authenticated on public.gac_chat_forums for select to authenticated using (true);
drop policy if exists gac_chat_forums_insert_self on public.gac_chat_forums;
create policy gac_chat_forums_insert_self on public.gac_chat_forums for insert to authenticated
with check (created_by = (select auth.uid()));
drop policy if exists gac_chat_forums_update_self on public.gac_chat_forums;
create policy gac_chat_forums_update_self on public.gac_chat_forums for update to authenticated
using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));

drop policy if exists gac_chat_presence_select_members on public.gac_chat_presence;
create policy gac_chat_presence_select_members on public.gac_chat_presence for select to authenticated
using (exists (select 1 from public.gac_chat_members m where m.room_id = room_id and m.user_id = (select auth.uid())));
drop policy if exists gac_chat_presence_insert_self on public.gac_chat_presence;
create policy gac_chat_presence_insert_self on public.gac_chat_presence for insert to authenticated
with check (user_id = (select auth.uid()) and exists (
  select 1 from public.gac_chat_members m where m.room_id = room_id and m.user_id = (select auth.uid())
));
drop policy if exists gac_chat_presence_update_self on public.gac_chat_presence;
create policy gac_chat_presence_update_self on public.gac_chat_presence for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.gac_join_chat_room(p_room_id text)
returns table(room_id text, room_name text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if p_room_id is null or length(trim(p_room_id)) <> 6 then
    raise exception 'Invalid room code';
  end if;
  if not exists (select 1 from public.gac_chat_rooms r where r.id = upper(trim(p_room_id))) then
    raise exception 'Room not found';
  end if;
  insert into public.gac_chat_members(room_id, user_id, username, role)
  values (upper(trim(p_room_id)), v_uid, 'Guest', 'member')
  on conflict (room_id, user_id) do nothing;
  return query
    select r.id, r.name, r.created_at
    from public.gac_chat_rooms r
    where r.id = upper(trim(p_room_id));
end;
$$;
revoke all on function public.gac_join_chat_room(text) from public, anon;
grant execute on function public.gac_join_chat_room(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gac-chat-media', 'gac-chat-media', false, 104857600,
  array['image/*','video/*','audio/*','application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/zip','application/x-rar-compressed'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists gac_chat_media_read_members on storage.objects;
create policy gac_chat_media_read_members on storage.objects for select to authenticated
using (bucket_id = 'gac-chat-media' and exists (
  select 1 from public.gac_chat_members m
  where m.room_id = (storage.foldername(name))[1] and m.user_id = (select auth.uid())
));
drop policy if exists gac_chat_media_insert_members on storage.objects;
create policy gac_chat_media_insert_members on storage.objects for insert to authenticated
with check (bucket_id = 'gac-chat-media' and exists (
  select 1 from public.gac_chat_members m
  where m.room_id = (storage.foldername(name))[1] and m.user_id = (select auth.uid())
));

create extension if not exists pgtap with schema extensions;

begin;

select extensions.plan(7);

select extensions.ok(
  not has_table_privilege('authenticated', 'public.gac_chat_members', 'UPDATE'),
  'authenticated has no table-wide UPDATE privilege'
);

select extensions.ok(
  has_column_privilege('authenticated', 'public.gac_chat_members', 'username', 'UPDATE'),
  'authenticated can update username'
);

select extensions.ok(
  has_column_privilege('authenticated', 'public.gac_chat_members', 'user_color', 'UPDATE'),
  'authenticated can update user_color'
);

select extensions.ok(
  not has_column_privilege('authenticated', 'public.gac_chat_members', 'role', 'UPDATE'),
  'authenticated cannot update role'
);

select extensions.ok(
  not has_column_privilege('authenticated', 'public.gac_chat_members', 'user_id', 'UPDATE'),
  'authenticated cannot update user_id'
);

select extensions.ok(
  not has_column_privilege('authenticated', 'public.gac_chat_members', 'room_id', 'UPDATE'),
  'authenticated cannot update room_id'
);

select extensions.ok(
  not has_column_privilege('authenticated', 'public.gac_chat_members', 'joined_at', 'UPDATE'),
  'authenticated cannot update joined_at'
);

select * from extensions.finish();
rollback;

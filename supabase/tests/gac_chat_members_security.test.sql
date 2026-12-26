begin;

select plan(6);

select ok(
  not has_table_privilege('authenticated', 'public.gac_chat_members', 'UPDATE'),
  'authenticated has no table-wide UPDATE privilege'
);

select ok(
  has_column_privilege('authenticated', 'public.gac_chat_members', 'username', 'UPDATE'),
  'authenticated can update username'
);

select ok(
  has_column_privilege('authenticated', 'public.gac_chat_members', 'user_color', 'UPDATE'),
  'authenticated can update user_color'
);

select ok(
  not has_column_privilege('authenticated', 'public.gac_chat_members', 'role', 'UPDATE'),
  'authenticated cannot update role'
);

select ok(
  not has_column_privilege('authenticated', 'public.gac_chat_members', 'user_id', 'UPDATE'),
  'authenticated cannot update user_id'
);

select ok(
  not has_column_privilege('authenticated', 'public.gac_chat_members', 'room_id', 'UPDATE'),
  'authenticated cannot update room_id'
);

select * from finish();
rollback;

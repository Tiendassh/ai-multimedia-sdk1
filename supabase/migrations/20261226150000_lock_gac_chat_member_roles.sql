-- Restrict self-service edits to cosmetic membership fields.
-- Role and membership identity changes remain server-side only.
--
-- This migration intentionally leaves the existing RLS policies in place.
-- The UPDATE policy still scopes a row to auth.uid(); column privileges
-- prevent authenticated clients from changing room_id, user_id, role or joined_at.

revoke update on table public.gac_chat_members from authenticated;

grant update (username, user_color)
  on table public.gac_chat_members
  to authenticated;

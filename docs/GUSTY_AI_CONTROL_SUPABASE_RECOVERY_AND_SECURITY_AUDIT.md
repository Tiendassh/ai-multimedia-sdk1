# GUSTY AI CONTROL — Supabase recovery and security audit

Date: 2026-12-26
Project: `gusty-ai-control` (`ztjwlasljwlkgqtkfkpi`)
Region: `sa-east-1`
Database: PostgreSQL 17
Status at audit: `ACTIVE_HEALTHY`

## Scope and safety

This audit used read-only project, migration, schema, grants, policy, and advisor queries. No database schema, data, policies, functions, grants, storage objects, or migration history were changed.

## Migration history recovered

The five applied migrations were recovered from `supabase_migrations.schema_migrations`, including their original SQL statements, and restored to this repository under `supabase/migrations/` using the exact version and name recorded by Supabase:

- `20261221212835_create_gusty_agent_task_control.sql`
- `20261223034434_gac_chat_cloud.sql`
- `20261223034445_gac_chat_rls_helpers.sql`
- `20261223034505_gac_chat_private_security_helpers.sql`
- `20261223034716_gac_chat_eight_character_codes.sql`

These files are a recovery of already-applied history, not new migrations to execute. The unrelated `docs/cards/supabase/schema.sql` describes a different schema and must not be applied to this project.

## Current public tables

- `gac_agents`
- `gac_tasks`
- `gac_task_events`
- `gac_chat_rooms`
- `gac_chat_members`
- `gac_chat_messages`
- `gac_chat_profiles`
- `gac_chat_forums`
- `gac_chat_presence`

All nine tables reported zero rows during this audit. RLS is enabled on all inspected tables.

The three task-control tables have no RLS policies. They also have no grants for `anon` or `authenticated`; access is intended for the trusted backend using `service_role`. Keep them unavailable to browser clients.

## Confirmed security issue: membership role updates

The current `gac_chat_members_update_self` policy allows an authenticated user to update their own membership row, with `USING (user_id = auth.uid())` and the same `WITH CHECK`. The authenticated role has table-level UPDATE and column-level UPDATE privileges including the `role` column.

Because the policy does not constrain which columns may change, a member can attempt to change their own `role` from `member` to `owner`. The role check constraint only limits values to `owner` or `member`; it does not enforce authorization.

### Proposed least-privilege correction (not applied)

Revoke table-wide and column-level UPDATE privileges from `authenticated`, then grant UPDATE only on the profile fields intended for self-service editing:

```sql
REVOKE UPDATE ON public.gac_chat_members FROM authenticated;
REVOKE UPDATE (room_id, user_id, username, user_color, role, joined_at)
  ON public.gac_chat_members FROM authenticated;
GRANT UPDATE (username, user_color)
  ON public.gac_chat_members TO authenticated;
```

The existing self-update RLS policy can remain as row-level protection, while PostgreSQL column privileges restrict the writable fields. Role changes should be performed only by a trusted backend using `service_role`, after application-level authorization. Validate the exact resulting grants and test both allowed profile edits and denied role changes before considering the fix complete.

This SQL is a reviewed proposal only. It has not been run against the live project. Generate the new migration filename using the Supabase CLI workflow before committing a new migration.

## Advisor result

The current Security Issues check completed and reported three informational findings: RLS enabled with no policies on `gac_agents`, `gac_tasks`, and `gac_task_events`. These are intentional under the current service-role-only access model; do not add permissive browser policies merely to silence the informational lint.

## Next implementation gates

1. Validate the recovered migration files against the database's recorded versions and repository history.
2. Review the proposed column-privilege correction and create a new migration using the Supabase CLI.
3. Apply only to an isolated development/staging database first; test allowed and denied operations with authenticated users.
4. Re-run security and performance checks and verify grants/policies after the change.
5. Implement the real server-side Supabase repository adapter; keep service-role credentials server-only.
6. Do not merge the feature PR or change production until CI, build, and staging verification pass and the user authorizes the production step.

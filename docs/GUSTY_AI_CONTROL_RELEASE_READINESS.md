# GUSTY AI CONTROL — Release Readiness (26 Dec 2026)

## Current deployment boundary

- Render service: `ai-multimedia-sdk1` (service ID `srv-dcji5b59el5s739o47fg`).
- Current Render branch: `main`; auto-deploy is enabled.
- Current live commit observed: `4178150f4bbfeecc035bee93696116fa76dbe130`.
- The feature branch `feature/gusty-control-baseline-audit` is not deployed to the production service.
- PR #3 remains the review path. Do not merge it or deploy the feature branch to the production service until release gates pass.

## Supabase migration and security

- Five historical migrations were recovered from the active project's migration history and committed under `supabase/migrations/`.
- A sixth additive migration restricts authenticated self-service updates on `gac_chat_members` to `username` and `user_color`.
- A pgTAP test verifies table-level UPDATE is absent and that only the two cosmetic columns remain writable; `role`, `user_id`, `room_id`, and `joined_at` are not writable.
- The migration has not been applied to the hosted project.
- The paid Supabase branch preview was declined. No branch was created and no branch cost was incurred.

## Local test strategy

- The current execution container has no Docker, Supabase CLI, or psql.
- `.github/workflows/supabase-local-tests.yml` was added to initialize a clean local Supabase stack in a GitHub Actions runner, rebuild it from committed migrations, and run pgTAP.
- The first workflow attempt and existing application CI both returned `startup_failure` with zero jobs. Therefore no test, migration replay, build, or lint result can be claimed yet. Verify/enable GitHub Actions for this repository, then rerun the workflows.
- Supabase CLI v3 is pinned to 3.0.0 in the workflow. CLI v3 database commands target the local stack by default; do not add `--remote` to this local test workflow.

## Critical application integration gap

The application currently uses `createSupabaseRepositoriesStub()`; when `PERSISTENCE_ADAPTER=supabase`, it still falls back to in-memory repositories. The public health endpoint explicitly reports Supabase inactive.

The current repository contracts require:
- users
- conversations
- messages
- prompts
- media jobs

The hosted Supabase schema currently contains:
- agent registry, task queue, task events
- chat rooms, memberships, messages, profiles, forums, presence

These are not yet a complete schema mapping for the current repository contracts. In addition, console authentication and sessions currently live in process memory. A production implementation therefore needs a reviewed persistent identity/session strategy, not just a Supabase client and a changed environment variable.

## Release gates

1. Enable GitHub Actions and obtain successful local Supabase migration replay + pgTAP results.
2. Review the privilege migration and test output; run Supabase security/performance/health checks again.
3. Design and version the missing persistence schema for users, conversations, prompts, and media jobs; decide how current chat tables map to the application domain without duplicating message stores.
4. Implement a real server-only Supabase repository adapter and durable authentication/session handling. Keep secret credentials server-side only.
5. Add repository and integration tests for create/read/update/delete, ownership, restart persistence, and error handling.
6. Resolve the existing application CI startup failure and get successful tests, typecheck, frontend build, and Docker build.
7. Deploy the feature branch to an isolated Render staging service/preview. Verify health, auth, persistence after restart, provider status, and mobile access.
8. Only after the staging checklist passes, request explicit approval for applying the security migration to the hosted Supabase project and for any production cutover.

## Explicitly not done

- No hosted Supabase schema, policies, data, or migration history changed.
- No paid Supabase branch or project was created.
- No Render production deploy, branch change, merge to `main`, or service reconfiguration was performed.

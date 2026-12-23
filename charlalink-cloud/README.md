# GUSTY CharlaLink Cloud

Cloud-hosted continuation of the original CharlaLink UI, isolated from the live legacy service.

## Deployment
- Render service: `gusty-charlalink-cloud`
- Root directory: `charlalink-cloud`
- Build: `npm ci --no-audit --no-fund && node --check server-cloud.js && node --check public/app.js`
- Start: `npm start`
- Health: `/healthz`
- Data project: `gusty-ai-control` (Supabase)

## Required configuration
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY` (publishable key only; never a secret key)
- `SUPABASE_BUCKET=gac-chat-media`
- `NODE_ENV=production`

Enable **Anonymous Sign-Ins** in Supabase Auth before the first browser session. The app creates anonymous Auth identities; database RLS restricts room messages and private media to room members. Do not expose a Supabase secret/service-role key in Render or the browser.

## Persistence and access
- Rooms, memberships, messages, profiles, forums and presence use dedicated `gac_chat_*` tables.
- Media is stored in the private `gac-chat-media` bucket and served with expiring signed URLs.
- Room invitations use eight-character codes; join attempts are rate-limited.
- The legacy CharlaLink service remains untouched until the cloud version passes end-to-end tests.

## Migrations
Apply the migrations in `supabase/migrations` in timestamp order. The migrations are additive and do not alter the existing GUSTY agent/task tables.

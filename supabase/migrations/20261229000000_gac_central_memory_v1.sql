-- GUSTY AI CONTROL central memory v1. Additive schema only.
create table if not exists public.gac_memory_conversations (
  id text primary key,
  user_id text not null,
  channel text not null default 'web',
  project_key text not null default 'general',
  title text not null default 'Nueva conversación',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create index if not exists gac_memory_conversations_user_updated_idx on public.gac_memory_conversations (user_id, updated_at desc);
create index if not exists gac_memory_conversations_project_updated_idx on public.gac_memory_conversations (project_key, updated_at desc);

create table if not exists public.gac_memory_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id text not null references public.gac_memory_conversations(id) on delete cascade,
  user_id text not null,
  role text not null check (role in ('system','user','assistant','agent','tool')),
  content text not null,
  channel text not null default 'web',
  project_key text not null default 'general',
  agent_key text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists gac_memory_messages_conversation_created_idx on public.gac_memory_messages (conversation_id, created_at asc);
create index if not exists gac_memory_messages_user_created_idx on public.gac_memory_messages (user_id, created_at desc);
create index if not exists gac_memory_messages_project_created_idx on public.gac_memory_messages (project_key, created_at desc);

create table if not exists public.gac_memory_threads (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  project_key text not null default 'general',
  title text not null,
  kind text not null default 'conversation' check (kind in ('conversation','project','agent_task','personal','decision','support')),
  status text not null default 'active' check (status in ('active','paused','closed')),
  summary text not null default '',
  last_touched_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists gac_memory_threads_user_touch_idx on public.gac_memory_threads (user_id, status, last_touched_at desc);
create index if not exists gac_memory_threads_project_touch_idx on public.gac_memory_threads (project_key, last_touched_at desc);

create table if not exists public.gac_memory_thread_messages (
  thread_id uuid not null references public.gac_memory_threads(id) on delete cascade,
  message_id uuid not null references public.gac_memory_messages(id) on delete cascade,
  conversation_id text not null,
  relevance smallint not null default 5 check (relevance between 1 and 10),
  created_at timestamptz not null default now(),
  primary key (thread_id, message_id)
);
create index if not exists gac_memory_thread_messages_conversation_idx on public.gac_memory_thread_messages (conversation_id);

create table if not exists public.gac_memory_notes (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid references public.gac_memory_threads(id) on delete set null,
  user_id text not null,
  project_key text not null default 'general',
  note_kind text not null check (note_kind in ('fact','decision','preference','open_loop','commitment','summary')),
  content text not null,
  confirmed boolean not null default false,
  status text not null default 'active' check (status in ('active','superseded','revoked')),
  evidence jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists gac_memory_notes_user_project_idx on public.gac_memory_notes (user_id, project_key, status, confirmed);
create index if not exists gac_memory_notes_thread_idx on public.gac_memory_notes (thread_id, created_at desc);

create table if not exists public.gac_memory_episodes (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  conversation_id text references public.gac_memory_conversations(id) on delete set null,
  summary text not null,
  topics jsonb not null default '[]'::jsonb,
  open_loops jsonb not null default '[]'::jsonb,
  mood text,
  created_at timestamptz not null default now()
);
create index if not exists gac_memory_episodes_user_created_idx on public.gac_memory_episodes (user_id, created_at desc);

create table if not exists public.gac_memory_agent_events (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  project_key text not null default 'general',
  task_id text,
  agent_key text not null,
  event_type text not null,
  instruction text,
  response text,
  execution_status text not null default 'unverified' check (execution_status in ('proposed','authorized','running','succeeded','failed','unverified')),
  artifacts jsonb not null default '[]'::jsonb,
  verification jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists gac_memory_agent_events_user_project_idx on public.gac_memory_agent_events (user_id, project_key, created_at desc);
create index if not exists gac_memory_agent_events_task_idx on public.gac_memory_agent_events (task_id, created_at desc);

alter table public.gac_memory_conversations enable row level security;
alter table public.gac_memory_messages enable row level security;
alter table public.gac_memory_threads enable row level security;
alter table public.gac_memory_thread_messages enable row level security;
alter table public.gac_memory_notes enable row level security;
alter table public.gac_memory_episodes enable row level security;
alter table public.gac_memory_agent_events enable row level security;

revoke all on public.gac_memory_conversations, public.gac_memory_messages, public.gac_memory_threads, public.gac_memory_thread_messages, public.gac_memory_notes, public.gac_memory_episodes, public.gac_memory_agent_events from anon, authenticated;
grant all on public.gac_memory_conversations, public.gac_memory_messages, public.gac_memory_threads, public.gac_memory_thread_messages, public.gac_memory_notes, public.gac_memory_episodes, public.gac_memory_agent_events to service_role;

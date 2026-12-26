create table public.gac_agents (
  id uuid primary key default gen_random_uuid(),
  agent_key text not null unique,
  display_name text not null,
  executor_type text not null default 'vps',
  capabilities jsonb not null default '[]'::jsonb,
  status text not null default 'offline' check (status in ('online','busy','offline','disabled')),
  last_seen_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.gac_tasks (
  id uuid primary key default gen_random_uuid(),
  created_by text,
  source text not null default 'gusty-ui',
  agent_id uuid references public.gac_agents(id) on delete set null,
  task_type text not null default 'instruction',
  title text not null,
  instruction text not null,
  input jsonb not null default '{}'::jsonb,
  status text not null default 'queued'
    check (status in ('queued','claimed','running','succeeded','failed','cancelled','needs_approval')),
  priority smallint not null default 5 check (priority between 1 and 10),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 3 check (max_attempts between 1 and 10),
  claimed_by text,
  lease_expires_at timestamptz,
  result jsonb,
  error text,
  requires_approval boolean not null default false,
  approved_at timestamptz,
  approved_by text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index gac_tasks_queue_idx on public.gac_tasks(status, priority desc, created_at asc);
create index gac_tasks_agent_idx on public.gac_tasks(agent_id, created_at desc);
create index gac_tasks_created_idx on public.gac_tasks(created_at desc);

create table public.gac_task_events (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.gac_tasks(id) on delete cascade,
  event_type text not null,
  actor text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index gac_task_events_task_idx on public.gac_task_events(task_id, created_at asc);

alter table public.gac_agents enable row level security;
alter table public.gac_tasks enable row level security;
alter table public.gac_task_events enable row level security;

revoke all on public.gac_agents, public.gac_tasks, public.gac_task_events from public, anon, authenticated;
grant all on public.gac_agents, public.gac_tasks, public.gac_task_events to service_role;
grant usage, select on sequence public.gac_task_events_id_seq to service_role;

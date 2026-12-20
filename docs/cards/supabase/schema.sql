-- Ejecutar en el editor SQL de Supabase cuando conectes la base.
create table characters (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text default '',
  personality text default '',
  scenario text default '',
  first_mes text default '',
  mes_example text default '',
  tags text[] default '{}',
  adult boolean default true,
  preset_id text default 'rp-adulto',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table consents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  age_confirmed_18_plus boolean default false,
  consent_policy_accepted boolean default false,
  adult_mode_enabled boolean default false,
  verified_at timestamptz default now()
);

create table media_jobs (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('image','video','audio')),
  provider_id text not null,
  status text not null default 'pending',
  adult_mode_requested boolean default false,
  payload jsonb not null,
  artifact_url text,
  error text,
  created_at timestamptz default now()
);

alter table characters enable row level security;
alter table consents enable row level security;
alter table media_jobs enable row level security;

create policy "own characters" on characters
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own consent" on consents
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own jobs" on media_jobs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index on characters (user_id, updated_at desc);
create index on media_jobs (user_id, created_at desc);

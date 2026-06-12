-- LeadForge initial schema: configs, jobs, leads + RLS
-- All tables are per-user; RLS ensures a user can only see their own rows.

-- ---------- enums ----------
create type job_status as enum (
  'pending', 'scraping', 'enriching', 'personalizing', 'done', 'failed'
);
create type lead_source as enum ('apify', 'gmaps');
create type email_status as enum ('verified', 'risky', 'unknown');
create type ai_provider as enum ('anthropic', 'openai');

-- ---------- updated_at helper ----------
create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- configs (one row per user) ----------
create table configs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  instantly_key_enc   text,
  anthropic_key_enc   text,
  openai_key_enc      text,
  ai_provider         ai_provider not null default 'anthropic',
  prompt_personalization text not null default
    'Write a single, specific one-line opener for a cold email to this lead. Reference their company and role. No greeting, no sign-off, under 30 words.',
  prompt_tone         text not null default 'Friendly, direct, and concise. No hype, no buzzwords.',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger configs_updated_at
  before update on configs
  for each row execute function set_updated_at();

-- ---------- jobs ----------
create table jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  params jsonb not null default '{}'::jsonb,
  status job_status not null default 'pending',
  lead_count int not null default 0,
  source_counts jsonb not null default '{"apify":0,"gmaps":0}'::jsonb,
  cost_estimate numeric(12,4) not null default 0,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index jobs_user_id_created_at_idx on jobs (user_id, created_at desc);

create trigger jobs_updated_at
  before update on jobs
  for each row execute function set_updated_at();

-- ---------- leads ----------
create table leads (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  first_name text,
  last_name  text,
  email      text,
  email_status email_status not null default 'unknown',
  company    text,
  title      text,
  linkedin   text,
  source     lead_source not null,
  personalization text,
  raw jsonb,
  created_at timestamptz not null default now()
);

create index leads_job_id_idx on leads (job_id);
create index leads_user_id_idx on leads (user_id);

-- ---------- RLS ----------
alter table configs enable row level security;
alter table jobs    enable row level security;
alter table leads   enable row level security;

-- configs: owner-only full access
create policy configs_select on configs for select using (auth.uid() = user_id);
create policy configs_insert on configs for insert with check (auth.uid() = user_id);
create policy configs_update on configs for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy configs_delete on configs for delete using (auth.uid() = user_id);

-- jobs: owner-only full access
create policy jobs_select on jobs for select using (auth.uid() = user_id);
create policy jobs_insert on jobs for insert with check (auth.uid() = user_id);
create policy jobs_update on jobs for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy jobs_delete on jobs for delete using (auth.uid() = user_id);

-- leads: owner-only full access
create policy leads_select on leads for select using (auth.uid() = user_id);
create policy leads_insert on leads for insert with check (auth.uid() = user_id);
create policy leads_update on leads for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy leads_delete on leads for delete using (auth.uid() = user_id);

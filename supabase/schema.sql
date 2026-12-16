-- Optional Supabase Free Tier Schema for CM KAMAL AI Portal Monitor
-- Run this inside the Supabase SQL Editor if you want cloud database sync
-- in addition to GitHub-based JSON monitoring logs.

create table if not exists public.monitoring_checks (
  id text primary key,
  checked_at timestamptz not null default now(),
  overall_status text not null check (overall_status in ('RED', 'ORANGE', 'YELLOW', 'GREEN')),
  portal_accessible boolean not null default false,
  application_form_accessible boolean not null default false,
  homepage_response_time_ms double precision,
  primary_http_code integer,
  payload jsonb not null
);

create index if not exists idx_monitoring_checks_checked_at
  on public.monitoring_checks (checked_at desc);

create table if not exists public.notification_history (
  id text primary key,
  created_at timestamptz not null default now(),
  event_type text not null,
  priority text not null default 'normal',
  title text not null,
  message text not null,
  payload jsonb not null
);

create index if not exists idx_notification_history_created_at
  on public.notification_history (created_at desc);

create table if not exists public.monitor_settings (
  id integer primary key default 1,
  config jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  subscription jsonb not null,
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security
alter table public.monitoring_checks enable row level security;
alter table public.notification_history enable row level security;
alter table public.monitor_settings enable row level security;
alter table public.push_subscriptions enable row level security;

-- Read access for dashboard (writes come from GitHub Actions service_role)
drop policy if exists "Public read monitoring checks" on public.monitoring_checks;
create policy "Public read monitoring checks"
  on public.monitoring_checks for select
  to anon, authenticated
  using (true);

drop policy if exists "Public read notification history" on public.notification_history;
create policy "Public read notification history"
  on public.notification_history for select
  to anon, authenticated
  using (true);

drop policy if exists "Public read monitor settings" on public.monitor_settings;
create policy "Public read monitor settings"
  on public.monitor_settings for select
  to anon, authenticated
  using (true);

drop policy if exists "Allow settings upsert from personal dashboard" on public.monitor_settings;
create policy "Allow settings upsert from personal dashboard"
  on public.monitor_settings for insert
  to anon, authenticated
  with check (id = 1);

drop policy if exists "Allow settings update from personal dashboard" on public.monitor_settings;
create policy "Allow settings update from personal dashboard"
  on public.monitor_settings for update
  to anon, authenticated
  using (id = 1)
  with check (id = 1);

-- Allow browser PWA to register its PushSubscription endpoint (no reads exposed publicly)
drop policy if exists "Allow push subscription registration" on public.push_subscriptions;
create policy "Allow push subscription registration"
  on public.push_subscriptions for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Allow push subscription update" on public.push_subscriptions;
create policy "Allow push subscription update"
  on public.push_subscriptions for update
  to anon, authenticated
  using (true)
  with check (true);

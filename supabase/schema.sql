-- CareConnect Supabase Database Schema
-- Run this SQL in your Supabase project's SQL Editor.

create extension if not exists "pgcrypto";

-- 1. Users / Caregivers & Receivers
create table if not exists public.cc_users (
  id uuid primary key default gen_random_uuid(),
  phone text unique not null,
  name text not null,
  role text not null default 'caregiver' check (role in ('caregiver', 'receiver')),
  avatar_url text not null default '',
  pin_hash text,
  created_at timestamptz not null default now()
);

alter table public.cc_users add column if not exists pin_hash text;

-- 2. Family Members
create table if not exists public.family_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.cc_users(id) on delete cascade,
  name text not null,
  short_name text not null,
  relationship text not null,
  phone text not null,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'ta', 'hi', 'te', 'ml')),
  status text not null default 'connected' check (status in ('connected', 'pending')),
  avatar_url text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_family_members_user_id on public.family_members(user_id);

-- 3. Voice Reminders
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.cc_users(id) on delete cascade,
  member_id uuid references public.family_members(id) on delete set null,
  member_name text not null,
  member_phone text not null,
  title text not null,
  message_en text not null,
  message_ta text not null default '',
  category text not null,
  date text not null,
  time text not null,
  repeat text not null default 'daily' check (repeat in ('daily', 'once', 'weekdays', 'weekly')),
  language text not null default 'en' check (language in ('en', 'ta', 'hi', 'te', 'ml')),
  status text not null default 'upcoming' check (status in ('upcoming', 'completed', 'missed', 'paused')),
  last_triggered_key text,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_reminders_user_id on public.reminders(user_id);
create index if not exists idx_reminders_status on public.reminders(status);

-- 4. User Settings
create table if not exists public.user_settings (
  user_id uuid primary key references public.cc_users(id) on delete cascade,
  default_language text not null default 'en' check (default_language in ('en', 'ta', 'hi', 'te', 'ml')),
  full_screen_call_alerts boolean not null default true,
  missed_reminder_alerts boolean not null default true,
  speaking_speed text not null default 'calm' check (speaking_speed in ('calm', 'normal')),
  auto_speakerphone boolean not null default false,
  ringtone text not null default 'marimba',
  updated_at timestamptz not null default now()
);

-- 5. Call History Logs
create table if not exists public.call_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.cc_users(id) on delete cascade,
  reminder_id uuid references public.reminders(id) on delete set null,
  title text not null,
  member_name text not null,
  language text not null check (language in ('en', 'ta', 'hi', 'te', 'ml')),
  outcome text not null check (outcome in ('completed', 'declined', 'missed')),
  duration_seconds integer not null default 0,
  summary text not null default '',
  confirmed_done boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_call_logs_user_id on public.call_logs(user_id);

-- 6. PWA Web Push & Firebase FCM Subscriptions (for lockscreen / background call alerts)
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.cc_users(id) on delete cascade,
  phone text not null,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  fcm_token text not null default '',
  timezone_offset_minutes integer not null default -330,
  user_agent text not null default '',
  updated_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_phone on public.push_subscriptions(phone);

-- Grant table privileges to anon and authenticated roles
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.cc_users to anon, authenticated;
grant select, insert, update, delete on table public.family_members to anon, authenticated;
grant select, insert, update, delete on table public.reminders to anon, authenticated;
grant select, insert, update, delete on table public.user_settings to anon, authenticated;
grant select, insert, update, delete on table public.call_logs to anon, authenticated;
grant select, insert, update, delete on table public.push_subscriptions to anon, authenticated;

-- Enable Row Level Security
alter table public.cc_users enable row level security;
alter table public.family_members enable row level security;
alter table public.reminders enable row level security;
alter table public.user_settings enable row level security;
alter table public.call_logs enable row level security;
alter table public.push_subscriptions enable row level security;

-- Development / Direct-Client Policies (allows the CareConnect PWA anon client to read/write)
-- For production multi-tenant hardening, replace these with Supabase Auth (auth.uid() = user_id) policies.
drop policy if exists "Allow anon access to cc_users" on public.cc_users;
create policy "Allow anon access to cc_users"
  on public.cc_users for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow anon access to family_members" on public.family_members;
create policy "Allow anon access to family_members"
  on public.family_members for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow anon access to reminders" on public.reminders;
create policy "Allow anon access to reminders"
  on public.reminders for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow anon access to user_settings" on public.user_settings;
create policy "Allow anon access to user_settings"
  on public.user_settings for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow anon access to call_logs" on public.call_logs;
create policy "Allow anon access to call_logs"
  on public.call_logs for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow anon access to push_subscriptions" on public.push_subscriptions;
create policy "Allow anon access to push_subscriptions"
  on public.push_subscriptions for all
  to anon, authenticated
  using (true)
  with check (true);

-- Enable Realtime on reminders and family_members (idempotent)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reminders'
  ) then
    alter publication supabase_realtime add table public.reminders;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'family_members'
  ) then
    alter publication supabase_realtime add table public.family_members;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'call_logs'
  ) then
    alter publication supabase_realtime add table public.call_logs;
  end if;
end $$;

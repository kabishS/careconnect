-- CareConnect PWA Web Push & Firebase FCM Subscriptions Table
-- Run this SQL in your Supabase project's SQL Editor to persist device push tokens across restarts.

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

alter table public.push_subscriptions add column if not exists fcm_token text not null default '';

create index if not exists idx_push_subscriptions_phone on public.push_subscriptions(phone);

grant select, insert, update, delete on table public.push_subscriptions to anon, authenticated;

alter table public.push_subscriptions enable row level security;

drop policy if exists "Allow anon access to push_subscriptions" on public.push_subscriptions;
create policy "Allow anon access to push_subscriptions"
  on public.push_subscriptions for all
  to anon, authenticated
  using (true)
  with check (true);

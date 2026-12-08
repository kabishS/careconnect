-- Run this migration in your Supabase SQL Editor to enable
-- English (en), Tamil (ta), Hindi (hi), Telugu (te), and Malayalam (ml).

alter table public.family_members drop constraint if exists family_members_preferred_language_check;
alter table public.family_members add constraint family_members_preferred_language_check
  check (preferred_language in ('en', 'ta', 'hi', 'te', 'ml'));

alter table public.reminders drop constraint if exists reminders_language_check;
alter table public.reminders add constraint reminders_language_check
  check (language in ('en', 'ta', 'hi', 'te', 'ml'));

alter table public.user_settings drop constraint if exists user_settings_default_language_check;
alter table public.user_settings add constraint user_settings_default_language_check
  check (default_language in ('en', 'ta', 'hi', 'te', 'ml'));

alter table public.call_logs drop constraint if exists call_logs_language_check;
alter table public.call_logs add constraint call_logs_language_check
  check (language in ('en', 'ta', 'hi', 'te', 'ml'));

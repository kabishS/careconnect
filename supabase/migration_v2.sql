-- Run this migration in your Supabase SQL Editor to add
-- custom ringtone storage and rich call report summaries.

alter table public.user_settings
  add column if not exists ringtone text not null default 'marimba';

alter table public.call_logs
  add column if not exists summary text not null default '',
  add column if not exists confirmed_done boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'call_logs'
  ) then
    alter publication supabase_realtime add table public.call_logs;
  end if;
end $$;

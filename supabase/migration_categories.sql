-- Run this migration in your Supabase SQL Editor to allow custom categories
-- (like "Eat Food", "Do the Work", etc.) in the reminders table.

alter table public.reminders drop constraint if exists reminders_category_check;

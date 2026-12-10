import { createClient } from '@supabase/supabase-js';

let cachedClient = null;

export function isSupabaseConfigured() {
  const url = (import.meta.env.VITE_SUPABASE_URL || '').trim();
  const key = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
  return Boolean(url && key && !url.includes('your-project-id'));
}

export function getSupabaseClient() {
  if (!isSupabaseConfigured()) return null;
  if (cachedClient) return cachedClient;

  const url = import.meta.env.VITE_SUPABASE_URL.trim();
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY.trim();

  cachedClient = createClient(url, key, {
    auth: { persistSession: false },
  });
  return cachedClient;
}

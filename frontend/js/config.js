window.PULSEDESK_CONFIG = {
  SUPABASE_URL: 'https://vquixrqizpakxodhllop.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_u3yvbv-AdU8LiHFt_QCmgg_097fLAj_',
  API_BASE: window.location.origin + '/api'
};

window.supabaseClient = window.supabase.createClient(
  window.PULSEDESK_CONFIG.SUPABASE_URL,
  window.PULSEDESK_CONFIG.SUPABASE_ANON_KEY
);

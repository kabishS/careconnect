const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const missingEnvVars = [
  !supabaseUrl && 'SUPABASE_URL',
  !supabaseAnonKey && 'SUPABASE_ANON_KEY',
  !supabaseServiceKey && 'SUPABASE_SERVICE_ROLE_KEY'
].filter(Boolean);

if (missingEnvVars.length > 0) {
  console.error(`[CONFIG ERROR] Missing environment variables: ${missingEnvVars.join(', ')}`);
}

const supabaseAuth =
  missingEnvVars.length === 0
    ? createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false } })
    : null;

const supabaseAdmin =
  missingEnvVars.length === 0
    ? createClient(supabaseUrl, supabaseServiceKey, { auth: { persistSession: false } })
    : null;

module.exports = { supabaseAuth, supabaseAdmin, missingEnvVars };

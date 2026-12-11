import fs from 'node:fs';
import path from 'node:path';

export function loadLocalEnvFile(rootDir) {
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim();
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

export function getCareConnectServerConfig(overrides = {}) {
  return {
    supabaseUrl: overrides.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL,
    supabaseAnonKey: overrides.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY,
    groqApiKey: overrides.GROQ_API_KEY || process.env.GROQ_API_KEY,
    vapidPublicKey: overrides.VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY,
    vapidPrivateKey: overrides.VAPID_PRIVATE_KEY || process.env.VAPID_PRIVATE_KEY,
    vapidSubject: overrides.VAPID_SUBJECT || process.env.VAPID_SUBJECT,
    firebaseServiceAccountJson:
      overrides.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
  };
}

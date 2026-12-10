import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { createGroqMiddleware } from './server/groqApi.mjs';
import { createPushMiddleware, startReminderPushScheduler } from './server/pushService.mjs';
import { createAuthMiddleware } from './server/authApi.mjs';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const getPushConfig = () => ({
    supabaseUrl: env.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL,
    supabaseAnonKey: env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY,
    vapidPublicKey: env.VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY,
    vapidPrivateKey: env.VAPID_PRIVATE_KEY || process.env.VAPID_PRIVATE_KEY,
    vapidSubject: env.VAPID_SUBJECT || process.env.VAPID_SUBJECT,
    firebaseServiceAccountJson:
      env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
  });

  const groqMiddleware = createGroqMiddleware(() => env.GROQ_API_KEY || process.env.GROQ_API_KEY);
  const pushMiddleware = createPushMiddleware(getPushConfig);
  const authMiddleware = createAuthMiddleware(getPushConfig);

  return {
    plugins: [
      react(),
      {
        name: 'careconnect-api-middleware',
        configureServer(server) {
          server.middlewares.use(authMiddleware);
          server.middlewares.use(groqMiddleware);
          server.middlewares.use(pushMiddleware);
          startReminderPushScheduler(getPushConfig);
        },
        configurePreviewServer(server) {
          server.middlewares.use(authMiddleware);
          server.middlewares.use(groqMiddleware);
          server.middlewares.use(pushMiddleware);
          startReminderPushScheduler(getPushConfig);
        },
      },
    ],
  };
});

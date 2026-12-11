import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { createAuthMiddleware } from './server/authApi.mjs';
import { getCareConnectServerConfig } from './server/config.mjs';
import { createGroqMiddleware } from './server/groqApi.mjs';
import { createPushMiddleware, startReminderPushScheduler } from './server/pushService.mjs';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const getConfig = () => getCareConnectServerConfig(env);

  const authMiddleware = createAuthMiddleware(getConfig);
  const groqMiddleware = createGroqMiddleware(() => getConfig().groqApiKey);
  const pushMiddleware = createPushMiddleware(getConfig);

  return {
    plugins: [
      react(),
      {
        name: 'careconnect-api-middleware',
        configureServer(server) {
          server.middlewares.use(authMiddleware);
          server.middlewares.use(groqMiddleware);
          server.middlewares.use(pushMiddleware);
          startReminderPushScheduler(getConfig);
        },
        configurePreviewServer(server) {
          server.middlewares.use(authMiddleware);
          server.middlewares.use(groqMiddleware);
          server.middlewares.use(pushMiddleware);
          startReminderPushScheduler(getConfig);
        },
      },
    ],
  };
});

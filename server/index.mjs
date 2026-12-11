import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAuthMiddleware } from './authApi.mjs';
import { getCareConnectServerConfig, loadLocalEnvFile } from './config.mjs';
import { createGroqMiddleware } from './groqApi.mjs';
import { createPushMiddleware, startReminderPushScheduler } from './pushService.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

loadLocalEnvFile(rootDir);
const getConfig = () => getCareConnectServerConfig();

const app = express();
app.disable('x-powered-by');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(createAuthMiddleware(getConfig));
app.use(createGroqMiddleware(() => getConfig().groqApiKey));
app.use(createPushMiddleware(getConfig));

startReminderPushScheduler(getConfig);

app.use(express.static(distDir, { index: 'index.html' }));

app.use((req, res) => {
  const indexHtml = path.join(distDir, 'index.html');
  if (fs.existsSync(indexHtml)) {
    return res.sendFile(indexHtml);
  }
  return res.status(404).send('Build output not found. Run npm run build first.');
});

const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '0.0.0.0';

app.listen(port, host, () => {
  console.log(`CareConnect Express server listening on http://${host}:${port}/`);
});

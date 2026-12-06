const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { missingEnvVars } = require('./config/supabase');

const authRoutes = require('./routes/auth');
const dashboardRoutes = require('./routes/dashboard');
const conversationRoutes = require('./routes/conversations');
const ticketRoutes = require('./routes/tickets');
const contactRoutes = require('./routes/contacts');
const chatbotRoutes = require('./routes/chatbot');
const automationRoutes = require('./routes/automations');
const workspaceRoutes = require('./routes/workspace');
const widgetPublicRoutes = require('./routes/widgetPublic');

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 4000;

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  })
);

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '1mb' }));

const widgetLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 90,
  standardHeaders: true,
  legacyHeaders: false
});

app.get('/api/health', (req, res) => {
  res.json({ ok: missingEnvVars.length === 0, missingEnvVars });
});

app.use('/api', (req, res, next) => {
  if (missingEnvVars.length > 0) {
    return res.status(500).json({
      error: `Server misconfigured: missing environment variable(s) ${missingEnvVars.join(', ')}. Add them in Vercel Project Settings -> Environment Variables and redeploy.`
    });
  }
  next();
});

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/automations', automationRoutes);
app.use('/api/workspace', workspaceRoutes);
app.use('/api/public/widget', widgetLimiter, widgetPublicRoutes);

app.use('/widget', express.static(path.join(__dirname, '../widget')));
app.use(express.static(path.join(__dirname, '../frontend')));

app.use((err, req, res, _next) => {
  console.error('[API Error]', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error'
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`PulseDesk SaaS server running on http://localhost:${PORT}`);
    console.log(`Demo Customer Storefront + Live Widget: http://localhost:${PORT}/widget/demo-storefront.html`);
  });
}

module.exports = app;

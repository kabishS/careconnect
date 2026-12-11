# CareConnect — Family Care & Voice Reminders

CareConnect is a mobile-first family care and AI voice reminder application built with **HTML, CSS, Bootstrap 5, JavaScript, React.js, Node.js, Express, and Supabase**.

## Project Structure

- `index.html` — HTML5 PWA entry point
- `src/` — React.js frontend (`App.jsx`, `context/`, `components/`, `screens/`, `services/`, `utils/`, `data/`, `lib/`)
- `server/` — Express 5 server (`index.mjs`), shared env config (`config.mjs`), PIN authentication (`authApi.mjs`), Groq voice/LLM/STT/TTS proxy (`groqApi.mjs`), and background push scheduler (`pushService.mjs`)
- `public/` — Service Worker (`sw.js`), Web App Manifest, and app icons
- `supabase/schema.sql` — Complete database schema, RLS policies, and Realtime setup
- `android/` — Optional native Android Kotlin lockscreen wrapper
- `tests/` — Automated Node test suite (`npm test`)

## Scripts

```bash
npm install      # Install dependencies
npm run dev      # Start Vite + CareConnect API middlewares locally
npm run build    # Build production frontend bundle to dist/
npm start        # Start Express production server
npm test         # Run automated unit & API tests
```

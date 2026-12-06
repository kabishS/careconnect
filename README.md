# PulseDesk — Customer Support, AI Agent & Automation SaaS

A complete, independent Tidio-inspired customer support SaaS built with **HTML5, CSS3, Vanilla JavaScript, Bootstrap 5, Node.js, Express.js, and Supabase (PostgreSQL, Auth, Realtime, Storage)**.

## Quick Start
1. Create a Supabase project and run `database/01_schema.sql`, `database/02_rls_policies.sql`, and `database/03_seed_demo.sql` in the SQL Editor.
2. Copy `backend/.env.example` to `backend/.env` and fill in `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
3. Update `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `frontend/js/config.js`.
4. Run `cd backend && npm install && npm start`.
5. Visit `http://localhost:4000` for the Admin Panel and `http://localhost:4000/widget/demo-storefront.html` to test the embeddable customer chat widget.

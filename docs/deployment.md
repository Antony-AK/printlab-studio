# Deployment Guide — Digital Heroes Web-to-Print

## 1. Supabase Setup (PostgreSQL + Auth + Storage)
1. Create a new Supabase project at https://supabase.com.
2. Open **SQL Editor** and run in order:
   - `database/migrations/001_initial_schema.sql`
   - `database/migrations/002_rls_policies.sql`
   - `database/seed/001_seed_data.sql`
3. Copy **Project URL**, **anon public key**, and **service_role secret** from **Project Settings -> API**.
4. Run `npm run seed:users` inside `backend/` (with `.env` configured) to create evaluator Customer & Admin accounts.

## 2. Backend Deployment (Render)
1. Create a new **Web Service** on Render connected to the GitHub repository.
2. Set **Root Directory** to `backend`.
3. **Build Command:** `npm install`
4. **Start Command:** `npm start`
5. Configure Environment Variables on Render:
   - `PORT=5000`
   - `NODE_ENV=production`
   - `FRONTEND_URL=https://<your-vercel-app>.vercel.app`
   - `SUPABASE_URL=...`
   - `SUPABASE_ANON_KEY=...`
   - `SUPABASE_SERVICE_ROLE_KEY=...`
   - `PAYMENT_PROVIDER=sandbox_test` (or `razorpay` with key/secret)

## 3. Frontend Deployment (Vercel)
1. Import the GitHub repository on Vercel.
2. Set **Root Directory** to `frontend`.
3. **Framework Preset:** Vite (`npm run build`, output `dist`).
4. Configure Environment Variables on Vercel:
   - `VITE_API_URL=https://<your-render-backend>.onrender.com/api`
   - `VITE_SUPABASE_URL=...`
   - `VITE_SUPABASE_ANON_KEY=...`
5. Add `vercel.json` SPA rewrite if needed so React Router paths resolve cleanly.

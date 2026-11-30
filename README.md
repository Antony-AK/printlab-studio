# Digital Heroes — Web-to-Print Platform (Complete Setup, Testing & Deployment Guide)

A production-oriented, Boutique Industrial web-to-print platform built with:
- **Frontend:** React, Vite, Tailwind CSS, Fabric.js, React Router, Axios, React Hook Form, Zod, Lucide Icons, Framer Motion
- **Backend:** Node.js, Express.js, PDFKit, Sharp, CSV Parse/Stringify, Archiver, Multer, Zod, Nodemailer
- **Database & Auth:** Supabase PostgreSQL, Supabase Auth, Supabase Storage, Row Level Security (RLS)

---

## Project Structure

```text
digitalherosassisgnment/
├── backend/                  # Express.js REST API, Pricing, PDF/PNG & CSV engines
├── frontend/                 # React + Vite + Tailwind + Fabric.js Design Studio
├── database/
│   ├── migrations/           # 001_initial_schema.sql, 002_rls_policies.sql, 003_storage_buckets.sql
│   └── seed/                 # 001_seed_data.sql (6 divisions, products, options, pricing, templates)
├── docs/                     # architecture.md, api-documentation.md, deployment.md
├── DEVELOPMENT_PROGRESS.md   # Implementation & verification tracker
└── README.md                 # This complete guide
```

---

## Step 1: Prerequisites

Make sure you have installed on your machine:
- **Node.js v20+** (check with `node -v`)
- **npm v10+** (check with `npm -v`)
- **Git** (check with `git --version`)
- A **Supabase** account (https://supabase.com)
- **GitHub**, **Render** (https://render.com), and **Vercel** (https://vercel.com) accounts for deployment

---

## Step 2: Set Up Supabase Database (Do This First)

1. Log in to **Supabase** and click **New Project**.
2. Once the project is ready, open **SQL Editor** in the left sidebar.
3. Run the following 4 SQL files **in this exact order** (copy-paste each file's contents and click **Run**):
   1. `database/migrations/001_initial_schema.sql` — Creates all 21 PostgreSQL tables, indexes, and triggers.
   2. `database/migrations/002_rls_policies.sql` — Enables Row Level Security and the auto-profile trigger.
   3. `database/migrations/003_storage_buckets.sql` — Creates private storage buckets and policies.
   4. `database/seed/001_seed_data.sql` — Seeds the 6 product divisions, configurable products, options, pricing rules, volume discount tiers, and design templates.
4. Go to **Project Settings → API** and copy:
   - **Project URL** (`SUPABASE_URL`)
   - **anon public** key (`SUPABASE_ANON_KEY`)
   - **service_role** secret key (`SUPABASE_SERVICE_ROLE_KEY`) — *Keep this secret; backend only!*

---

## Step 3: Install Dependencies

Open two terminals in your IDE (or run sequentially):

### Terminal 1 — Backend
```bash
cd backend
npm install
```

### Terminal 2 — Frontend
```bash
cd frontend
npm install
```

---

## Step 4: Configure Environment Variables

### 4A. Backend (`backend/.env`)
Create `backend/.env` by copying `backend/.env.example`:
```bash
cd backend
cp .env.example .env
```
Fill in `backend/.env`:
```env
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173

SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY

# Payment adapter: keeps sandbox_test active unless Razorpay keys are provided
PAYMENT_PROVIDER=sandbox_test
PAYMENT_PROVIDER_KEY=
PAYMENT_PROVIDER_SECRET=

# Optional SMTP email credentials (if empty, emails are logged in the notifications table)
EMAIL_FROM=noreply@digitalheroes.print
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=

STORAGE_LOCAL_DIR=./storage
```

### 4B. Frontend (`frontend/.env`)
Create `frontend/.env` by copying `frontend/.env.example`:
```bash
cd frontend
cp .env.example .env
```
Fill in `frontend/.env`:
```env
VITE_API_URL=http://localhost:5000/api
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```
> **Never** put `SUPABASE_SERVICE_ROLE_KEY` in `frontend/.env`.

---

## Step 5: Seed Test Customer & Admin Accounts

From the `backend/` folder, run:
```bash
cd backend
npm run seed:users
```
This creates two ready-to-use accounts in Supabase Auth + `profiles`:
- **Customer:** `customer@digitalheroes.test` / `Customer@2026!`
- **Administrator:** `admin@digitalheroes.test` / `Admin@2026!`

*(You can override these using `SEED_CUSTOMER_EMAIL`, `SEED_CUSTOMER_PASSWORD`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` environment variables.)*

---

## Step 6: Run Backend & Frontend Locally

### Start Backend API (Terminal 1)
```bash
cd backend
npm run dev
```
You should see: `[Digital Heroes API] Listening on port 5000 (development)`.  
Verify health check in browser: http://localhost:5000/api/health

### Start Frontend App (Terminal 2)
```bash
cd frontend
npm run dev
```
Open the app in your browser: http://localhost:5173

---

## Step 7: Test Everything

### 7A. Automated Backend Tests
Run the unit & API integration test suite (Pricing Engine, Print-File PDF/PNG Generator, CSV Processor, Express Auth/Validation):
```bash
cd backend
npm test
```
Expected: **13/13 tests passing** across 4 test suites.

### 7B. Frontend Production Build Check
```bash
cd frontend
npm run build
```
Expected: Builds cleanly into `frontend/dist/` with 0 errors.

### 7C. End-to-End Manual Workflow Checklist
1. **Storefront & Dynamic Pricing:**
   - Visit `/divisions` and `/products` to verify all 6 divisions load from PostgreSQL.
   - Open any product (e.g., *Custom Die-Cut Vinyl Stickers*), change width, height, material, finish, and quantity (`25`, `50`, `100`, `500`), and verify unit price, volume discount tier, and 18% GST update live from `POST /api/pricing/calculate`.
2. **Design Studio (`/studio`):**
   - Add text, change font/size/color/tracking, upload an image or `.svg`/`.ai`, move/resize/rotate objects inside the dashed printable safe zone, test Undo/Redo & Shrink-to-Fit, then click **Save Design**.
3. **Cart & Checkout (`/cart` → `/checkout`):**
   - Sign in as `customer@digitalheroes.test`.
   - Add configured product to cart, fill shipping details, place order, and confirm the **Sandbox Test Payment** (server verifies payment & issues invoice).
4. **Proof Approval Gate & Production Files:**
   - Open a second browser/incognito window and sign in as `admin@digitalheroes.test` at `/admin`.
   - On the new order, click **Generate Proof** (creates Proof V1) — verify **Generate Print Files** remains **locked/disabled** until customer approval.
   - Switch back to Customer (`/dashboard` → **Proofs & Approvals**), view Proof V1 preview, test **Request Revision** (or **Approve V1 for Production**).
   - Switch back to Admin (`/admin`), click **Generate Print Files** (now unlocked), download the generated `OrderID_ProductType_Date_Print.pdf`, PNG, and Metadata JSON, and advance the order through `PRODUCTION` → `COMPLETED`.
5. **Customer Reorder, Invoice & CSV Variable Data:**
   - In Customer `/dashboard`, download the PDF Invoice, test **One-Click Reorder**, and go to **CSV Variable Data** to upload a CSV (e.g., columns `bib_no,name,cat`), map columns, validate rows, and download the generated per-row PDF ZIP.

---

## Step 8: Deploy to Production (GitHub + Render + Vercel)

### 8A. Push to GitHub
```bash
git init
git add .
git commit -m "Initial Digital Heroes web-to-print platform"
git branch -M main
git remote add origin https://github.com/<YOUR_USERNAME>/<YOUR_REPO>.git
git push -u origin main
```

### 8B. Deploy Backend to Render
1. On **Render**, create a **New Web Service** and connect your GitHub repository.
2. Configure:
   - **Root Directory:** `backend`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
3. Add Environment Variables in Render:
   - `PORT=5000`
   - `NODE_ENV=production`
   - `FRONTEND_URL=https://<your-vercel-app>.vercel.app` *(update after Vercel deploy)*
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `PAYMENT_PROVIDER=sandbox_test`
4. Copy your live Render URL (e.g., `https://digital-heroes-api.onrender.com`).

### 8C. Deploy Frontend to Vercel
1. On **Vercel**, click **Add New Project** and import the same GitHub repository.
2. Configure:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add Environment Variables in Vercel:
   - `VITE_API_URL=https://digital-heroes-api.onrender.com/api`
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Deploy! Then copy your Vercel URL and update `FRONTEND_URL` in Render so CORS allows your live frontend.
5. Verify the live site by visiting `https://<your-vercel-app>.vercel.app` and `https://<your-render-app>.onrender.com/api/health`.

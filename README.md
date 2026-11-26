# NR Gear — Internal Office Camera Equipment & Checkout PWA

A mobile-first Progressive Web App (PWA) for managing office camera equipment inventory, usage requests, admin approvals, and return inspections using **Next.js (App Router)**, **Tailwind CSS**, and **Supabase**.

## Key Features

1. **Staff Authentication & 2 Roles (`User` & `Admin`)**
   - Dedicated employee sign-in portal (`/login`).
   - **User Role**: Browse the real-time catalog, request gear with **Used By** (operator/crew name), start/return dates, and project notes (`Pending Approval`), and track submissions in **My Requests** (`/pemakaian`).
   - **Admin Role**: Approve or reject incoming requests, confirm returns with condition checks (`Good`, `Needs Repair`, `Need Replacement`), add new gear, and manage `Maintenance` status in **Approvals & Returns** (`/admin`).
2. **Real-Time Equipment Catalog (`/`)**
   - Categories: `Camera`, `Lens`, `Lighting`, `Audio`, `Accessories`.
   - Displays studio photos, asset name, serial number (`SN-...`), storage location, condition, and live status badges (`Available` green, `In Use` amber + operator name, `Maintenance` red).
   - Instant search plus category and status filters.
3. **Usage History (`/riwayat`)**
   - Complete audit trail filterable by specific equipment item, showing who used the gear, who requested it, project purpose, dates, and return condition notes.
4. **Mobile-First & Progressive Web App (PWA)**
   - One-handed bottom navigation bar on mobile and sidebar navigation on desktop browsers.
   - Configured with `public/manifest.json`, Service Worker (`public/sw.js`), `apple-mobile-web-app-capable`, `apple-touch-icon.png` (180×180), and maskable icons (192×192 & 512×512) using the NR Gear brand icon.

## Running Locally

```bash
npm install
npm run dev
```

Without `.env.local`, the app runs in **Interactive Demo Mode** (`localStorage`) with ready-to-use accounts:
- **Staff User**: `nadia.putri@nrgear.io` / `staff123`
- **Admin**: `admin@nrgear.io` / `admin123`

## Connecting to Supabase (Production)

1. Create a new project at [Supabase](https://supabase.com).
2. Run these scripts in **SQL Editor**:
   - `supabase/schema.sql` (creates `profiles`, `equipment`, `loans`, RLS policies, atomic RPCs `approve_loan`, `reject_loan`, `confirm_return`, and Realtime).
   - `supabase/seed.sql` (optional: seeds 12 starter camera/studio items).
3. Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Create employee accounts in **Authentication > Users** and promote admins via SQL:
   ```sql
   update public.profiles
   set role = 'admin', full_name = 'Admin Name', department = 'Equipment Ops'
   where email = 'admin@yourcompany.com';
   ```

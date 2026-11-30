# Digital Heroes Web-to-Print Platform — System Architecture

## 1. High-Level Architecture

The platform follows a decoupled three-tier architecture:

1. **Frontend (React + Vite + Tailwind CSS + Fabric.js)**
   - **Storefront & Configurator:** Public catalog across 6 product divisions, dynamic option selection, real-time server-calculated pricing.
   - **Design Studio:** Browser-based Fabric.js canvas with printable-area boundaries, bleed/safe-zone guides, shrink-to-fit text, tracking adjustments, SVG sanitization, and multi-format upload (PDF, SVG, PNG, AI).
   - **Customer & Admin Dashboards:** Role-gated workspaces for order tracking, proof versioning/approval, CSV variable-data jobs, one-click reordering, and 6-stage manufacturing pipeline management.

2. **Backend API (Node.js + Express.js)**
   - **Auth & RBAC Middleware:** Validates Supabase JWTs via `supabase.auth.getUser(token)` and enforces `customer` vs `admin` roles against `profiles.role`.
   - **Pricing Engine:** Deterministic integer-paise calculation (`area * material_rate * quantity + setup_fee` or configurable formula per product family), applying volume discount tiers and GST/tax. Never trusts client-submitted prices.
   - **Print-File Generation Engine:** Uses `PDFKit` and `Sharp` to render high-resolution print-ready PDFs and PNG previews with configurable DPI, bleed margins, and `OrderID_ProductType_Date_Output` naming. Strictly gated behind proof approval.
   - **CSV Variable-Data Engine:** Parses CSV uploads, inspects headers, validates rows, maps columns to template placeholders, applies text fitting, and generates one production PDF/PNG per valid row.
   - **Payment & Notification Adapters:** Pluggable Razorpay/Stripe adapter with idempotency keys & signature verification (plus clearly labelled sandbox test mode when keys are absent), and configurable email notifications.

3. **Database & Storage (Supabase PostgreSQL + Auth + Storage)**
   - **21 Core Tables** with foreign keys, check constraints, indexes, and Row Level Security (RLS).
   - **Storage Buckets:** `artwork-uploads` (private), `design-previews` (private/signed), `proofs` (private/signed), `production-files` (admin-only), `csv-jobs` (private).

---

## 2. Database Entity-Relationship Overview

```
auth.users (Supabase Auth)
  └── 1:1 ──▶ profiles (id, email, full_name, role, phone, company, status)

product_categories (6 divisions)
  └── 1:N ──▶ products (category_id, name, slug, specs, print_width_mm, print_height_mm, bleed_mm, dpi, min_qty)
                ├── 1:N ──▶ product_options (material, finish, orientation, custom params + rate modifiers)
                ├── 1:N ──▶ pricing_rules (formula_type, base_rate_paise, setup_fee_paise, tax_rate_bps)
                ├── 1:N ──▶ discount_tiers (min_qty, max_qty, discount_bps)
                └── 1:N ──▶ design_templates (canvas_json, preview_url, placeholders)

profiles (customer_id)
  ├── 1:N ──▶ designs (product_id, name, config_json, current_version)
  │             └── 1:N ──▶ design_versions (version_number, canvas_json, preview_path, source_file_path)
  ├── 1:N ──▶ orders (order_number, status, subtotal_paise, discount_paise, tax_paise, total_paise, parent_order_id)
  │             ├── 1:N ──▶ order_items (product_id, design_id, config_json, qty, unit_price_paise, total_paise)
  │             ├── 1:N ──▶ order_status_history (from_status, to_status, changed_by, note)
  │             ├── 1:N ──▶ payments (provider, provider_order_id, provider_payment_id, amount_paise, status, idempotency_key)
  │             ├── 1:N ──▶ proofs (version_number, file_path, status, created_by)
  │             │             └── 1:N ──▶ proof_approvals (action, comment, actor_id, created_at) [immutable]
  │             ├── 1:N ──▶ production_files (proof_id, file_type, file_path, file_name, dpi, metadata)
  │             ├── 1:N ──▶ csv_jobs (file_path, column_mapping, total_rows, valid_rows, status)
  │             │             └── 1:N ──▶ csv_job_rows (row_index, row_data, status, error_message, output_file_path)
  │             └── 1:1 ──▶ invoices (invoice_number, pdf_path, total_paise, issued_at)
  ├── 1:N ──▶ notifications (type, channel, recipient, subject, status, sent_at)
  └── 1:N ──▶ audit_logs (actor_id, action, entity_type, entity_id, metadata)
```

---

## 3. Security & Access Control

- **Backend Service Role:** Only the Express backend holds `SUPABASE_SERVICE_ROLE_KEY`. The frontend only uses `SUPABASE_ANON_KEY`.
- **RLS Policies:** Customers can only `SELECT`/`INSERT`/`UPDATE` their own `designs`, `orders`, `proof_approvals`, `csv_jobs`, and `invoices`. Admins (verified via `profiles.role = 'admin'`) have full administrative access.
- **Approval Gate:** `POST /api/admin/orders/:id/generate-files` and `GET /api/admin/orders/:id/files` verify that the order has an approved proof in `proof_approvals` matching the latest `proofs.id` before generating or serving production files.
- **Financial Integrity:** All monetary values are stored as integer **paise** (`BIGINT` / `INTEGER`, where 100 paise = ₹1). Percentages use basis points (`bps`, where 100 bps = 1%).

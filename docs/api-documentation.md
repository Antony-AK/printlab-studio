# Digital Heroes REST API Documentation

Base URL: `/api`  
Authentication: Bearer JWT (`Authorization: Bearer <access_token>`) issued by Supabase Auth via `/api/auth/login` or `/api/auth/register`.

## Authentication
- `POST /api/auth/register` — Register a new customer account.
- `POST /api/auth/login` — Authenticate and receive Supabase JWT + profile.
- `POST /api/auth/logout` — Log out current session.
- `GET /api/auth/me` — Get authenticated user profile.
- `PATCH /api/auth/me` — Update customer profile & shipping address.

## Products & Pricing
- `GET /api/products/categories` — List all 6 active product divisions.
- `GET /api/products` — List configurable products (`?categorySlug=...`).
- `GET /api/products/:id` — Get product by UUID or slug with options, pricing rules, discount tiers, and templates.
- `POST /api/pricing/calculate` — Server-side integer-paise pricing calculation.

## Design Studio & Artwork
- `GET /api/designs` — List customer's saved designs.
- `GET /api/designs/:id` — Retrieve design & version history.
- `POST /api/designs` — Save a new design (creates v1).
- `PUT /api/designs/:id` — Update design (creates next version v2, v3...).
- `POST /api/designs/upload-artwork` — Upload PNG/JPG/SVG/PDF/AI with MIME validation & SVG sanitization.

## Orders, Checkout & Invoices
- `GET /api/orders` — List customer's own orders.
- `GET /api/orders/:id` — Get order details, items, status history, proofs, and payments.
- `POST /api/orders` — Create order with server-verified pricing & payment order initiation.
- `POST /api/orders/verify-payment` — Verify payment signature/token idempotently & auto-issue invoice.
- `POST /api/orders/:id/reorder` — Reorder with live price & specification revalidation.
- `GET /api/orders/:id/invoice` — Download generated PDF tax invoice.

## Proofs & Approvals
- `GET /api/orders/:orderId/proofs` — List proof versions and immutable approval records.
- `POST /api/orders/:orderId/proofs` — *(Admin)* Generate/upload a new proof version.
- `POST /api/proofs/:id/approve` — *(Customer)* Approve proof version (unlocks production).
- `POST /api/proofs/:id/request-revision` — *(Customer)* Request revision with comments.

## CSV Variable-Data Processing
- `GET /api/csv` — List customer's CSV batch jobs.
- `POST /api/csv/upload` — Upload CSV and inspect headers.
- `POST /api/csv/:id/validate` — Map columns & validate rows (missing, empty, duplicates).
- `POST /api/csv/:id/process` — Generate one print PDF per valid row and bundle into ZIP.
- `GET /api/csv/:id/download` — Download generated ZIP archive.

## Administrator Production & Analytics
- `GET /api/admin/production` — List/search/filter all orders across the 6-stage pipeline.
- `PATCH /api/admin/orders/:id/status` — Advance order stage (enforces valid transitions & proof approval gate).
- `POST /api/admin/orders/:id/generate-files` — Generate `OrderID_ProductType_Date_Output` PDF, PNG, and metadata (approval-gated).
- `GET /api/admin/orders/:id/files` — List production files for an order.
- `GET /api/admin/files/:fileId/download` — Download production file.
- `GET /api/admin/customers` — Search & list customers.
- `PATCH /api/admin/customers/:id/status` — Activate or suspend customer account.
- `GET /api/admin/analytics/overview` — Order & revenue KPIs.
- `GET /api/admin/analytics/products` — Throughput by product division.
- `GET /api/admin/analytics/export` — Export orders report as CSV.

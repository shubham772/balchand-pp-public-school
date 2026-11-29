# Balchand P P Public School ERP

## Local setup

1. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (or use `VITE_SUPABASE_ANON_KEY`).
2. Run `supabase/schema.sql` in the Supabase SQL editor.
3. Create the first admin Auth user, then provision its `profiles` row with role `admin` from the trusted Supabase SQL editor using its Auth UUID. After signing in, create other Auth users and provision their profiles in **Staff & teachers**. Never put a service-role key in the browser.
4. Run `npm install` and `npm run dev`.

The public school website loads at `/` with pages at `/about`, `/academics`, `/admissions`, `/notices`, `/faculty`, `/gallery` and `/contact`. Staff sign in at `/login`; authenticated staff are directed to `/dashboard`. Admins and principals manage public copy, notices, gallery images and faculty details at `/dashboard/cms`.

The ERP dashboard is available at `/dashboard`. Admin and principal accounts can manage fee heads at `/dashboard/fees/schedule`, collect payments at `/dashboard/fees/payments`, and print invoices or receipts from the invoice link. Payments are posted through the role-checked `record_fee_payment` RPC; receipts are rendered as printable A5 HTML and are not stored in Supabase Storage.

Fee batches include monthly fees each month, quarterly fees in April/July/October/January, annual fees in April, and one-time fees once per academic year. Run the complete `supabase/schema.sql` in the Supabase SQL editor before using the fee modules.

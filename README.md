# Golden Trust Accounting (Petty Cash -> SOPL & SOFP)

Starter double-entry accounting repo for a used-car trading business (vehicle inventory costing, petty cash vouchers, leasehold building depreciation, monthly SOPL & SOFP).

## Setup
1. Create a PostgreSQL database and run:
   - `psql "$DATABASE_URL" -f db/schema.sql`
   - `psql "$DATABASE_URL" -f db/seed_coa.sql`
2. Keep `.env` and real voucher exports out of Git (already in `.gitignore`).
3. Run the Next.js demo UI:
   - `npm install`
   - `npm run dev`

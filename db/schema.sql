CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  CREATE TYPE account_type AS ENUM ('asset', 'liability', 'equity', 'revenue', 'cogs', 'expense');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE vehicle_status AS ENUM ('in_repair', 'for_sale', 'sold');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE voucher_status AS ENUM ('draft', 'approved', 'posted', 'void');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE source_type AS ENUM (
    'petty_cash',
    'vehicle_buy',
    'vehicle_repair',
    'vehicle_sell',
    'rent',
    'payroll',
    'depreciation',
    'capital',
    'adjustment'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS accounts (
  code          VARCHAR(24) PRIMARY KEY,
  name          TEXT NOT NULL,
  type          account_type NOT NULL,
  normal_side   VARCHAR(6) NOT NULL CHECK (normal_side IN ('debit', 'credit')),
  main_group    TEXT,
  sub_group     TEXT,
  report_type   TEXT, -- 'SOFP' or 'SOPL'
  is_header     BOOLEAN NOT NULL DEFAULT FALSE,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS vehicles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stock_code      TEXT UNIQUE NOT NULL,
  make_model      TEXT NOT NULL,
  plate_or_vin    TEXT,
  status          vehicle_status NOT NULL DEFAULT 'in_repair',
  purchase_date   DATE NOT NULL,
  sale_date       DATE,
  sale_price      NUMERIC(18, 2),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fixed_assets (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                TEXT NOT NULL,
  account_code        VARCHAR(24) NOT NULL REFERENCES accounts(code),
  accum_depr_code     VARCHAR(24) NOT NULL REFERENCES accounts(code),
  depr_expense_code   VARCHAR(24) NOT NULL REFERENCES accounts(code),
  cost                NUMERIC(18, 2) NOT NULL CHECK (cost >= 0),
  placed_in_service   DATE NOT NULL,
  useful_life_months  INT NOT NULL CHECK (useful_life_months > 0),
  accum_depr          NUMERIC(18, 2) NOT NULL DEFAULT 0,
  is_active           BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS journal_entries (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_date    DATE NOT NULL,
  source_type   source_type NOT NULL,
  source_id     UUID,
  memo          TEXT,
  is_posted     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS journal_lines (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_entry_id  UUID NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  account_code      VARCHAR(24) NOT NULL REFERENCES accounts(code),
  vehicle_id        UUID REFERENCES vehicles(id),
  debit             NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit            NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (credit >= 0),
  memo              TEXT,
  CONSTRAINT chk_one_sided_line CHECK (
    (debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0)
  )
);

CREATE INDEX IF NOT EXISTS idx_jl_account ON journal_lines(account_code);
CREATE INDEX IF NOT EXISTS idx_jl_vehicle ON journal_lines(vehicle_id);

CREATE TABLE IF NOT EXISTS petty_cash_vouchers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_no      TEXT UNIQUE NOT NULL,
  voucher_date    DATE NOT NULL,
  payee           TEXT NOT NULL,
  description     TEXT NOT NULL,
  amount          NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  expense_code    VARCHAR(24) NOT NULL REFERENCES accounts(code),
  vehicle_id      UUID REFERENCES vehicles(id),
  receipt_url     TEXT,
  status          voucher_status NOT NULL DEFAULT 'draft',
  journal_id      UUID REFERENCES journal_entries(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION post_journal_entry(
  p_entry_date DATE,
  p_source_type source_type,
  p_source_id UUID,
  p_memo TEXT,
  p_lines JSONB
) RETURNS UUID
LANGUAGE plpgsql AS $$
DECLARE
  v_entry_id UUID;
  v_total_debit NUMERIC(18, 2);
  v_total_credit NUMERIC(18, 2);
BEGIN
  SELECT
    COALESCE(SUM((x->>'debit')::NUMERIC), 0),
    COALESCE(SUM((x->>'credit')::NUMERIC), 0)
  INTO v_total_debit, v_total_credit
  FROM jsonb_array_elements(p_lines) AS x;

  IF v_total_debit <= 0 OR v_total_debit <> v_total_credit THEN
    RAISE EXCEPTION 'Unbalanced journal entry: debit=% credit=%', v_total_debit, v_total_credit;
  END IF;

  INSERT INTO journal_entries (entry_date, source_type, source_id, memo, is_posted)
  VALUES (p_entry_date, p_source_type, p_source_id, p_memo, TRUE)
  RETURNING id INTO v_entry_id;

  INSERT INTO journal_lines (journal_entry_id, account_code, vehicle_id, debit, credit, memo)
  SELECT
    v_entry_id,
    (x->>'account_code')::VARCHAR(24),
    NULLIF(x->>'vehicle_id', '')::UUID,
    COALESCE((x->>'debit')::NUMERIC, 0),
    COALESCE((x->>'credit')::NUMERIC, 0),
    x->>'memo'
  FROM jsonb_array_elements(p_lines) AS x;

  RETURN v_entry_id;
END;
$$;

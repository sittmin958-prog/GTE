-- Monthly SOPL
WITH period_balances AS (
  SELECT
    a.code,
    a.name,
    a.type,
    COALESCE(SUM(jl.debit), 0) AS debit,
    COALESCE(SUM(jl.credit), 0) AS credit
  FROM accounts a
  LEFT JOIN journal_lines jl ON jl.account_code = a.code
  LEFT JOIN journal_entries je
    ON je.id = jl.journal_entry_id
   AND je.is_posted = TRUE
   AND je.entry_date BETWEEN :start_date AND :end_date
  WHERE a.is_header = FALSE AND a.type IN ('revenue', 'cogs', 'expense')
  GROUP BY a.code, a.name, a.type
)
SELECT code, name, type,
  CASE WHEN type = 'revenue' THEN credit - debit ELSE debit - credit END AS amount
FROM period_balances
ORDER BY code;

-- Monthly SOFP (As of month-end)
WITH balances AS (
  SELECT
    a.code, a.name, a.type, a.normal_side,
    COALESCE(SUM(jl.debit), 0) AS debit,
    COALESCE(SUM(jl.credit), 0) AS credit
  FROM accounts a
  LEFT JOIN journal_lines jl ON jl.account_code = a.code
  LEFT JOIN journal_entries je
    ON je.id = jl.journal_entry_id
   AND je.is_posted = TRUE
   AND je.entry_date <= :as_of_date
  WHERE a.is_header = FALSE
  GROUP BY a.code, a.name, a.type, a.normal_side
),
net_income AS (
  SELECT
    COALESCE(SUM(CASE WHEN type = 'revenue' THEN credit - debit ELSE 0 END), 0)
    - COALESCE(SUM(CASE WHEN type IN ('cogs', 'expense') THEN debit - credit ELSE 0 END), 0) AS profit
  FROM balances
)
SELECT code, name, type,
  CASE WHEN normal_side = 'debit' THEN debit - credit ELSE credit - debit END AS amount
FROM balances
WHERE type IN ('asset', 'liability', 'equity')
UNION ALL
SELECT '3999', 'Current Period Net Income', 'equity', profit
FROM net_income
ORDER BY code;

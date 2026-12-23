"use client";

import { useMemo, useState } from "react";
import { COA } from "../src/coa";

type Voucher = {
  id: string;
  date: string;
  payee: string;
  description: string;
  amount: number;
  debitCode: string;
};

const EXPENSE_OPTIONS = [
  { code: COA.usedCarInventory, label: "200-2001 · Vehicle Inventory (Buy / Repair)" },
  { code: COA.salesCommission, label: "600-1003 · Sales Commission Incentive" },
  { code: COA.mealAllowance, label: "600-1008 · Meal Allowance" },
  { code: COA.travellingExpense, label: "600-1009 · Travelling Expense" },
  { code: COA.customerEntertainment, label: "600-4004 · Customer & Dealers Entertainment" },
  { code: COA.charityDonation, label: "600-7003 · Charity & Donation" },
  { code: COA.depBuilding, label: "600-9001 · Depreciation - Building" },
];

export default function AccountingPage() {
  const [openingCash] = useState(50_000_000);
  const [carSales] = useState(25_000_000);
  const [carCogs] = useState(18_000_000);

  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payee, setPayee] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [debitCode, setDebitCode] = useState<string>(COA.mealAllowance);

  function addVoucher(e: React.FormEvent) {
    e.preventDefault();
    const numeric = Number(amount);
    if (!payee.trim() || !numeric || numeric <= 0) return;

    setVouchers((prev) => [
      {
        id: `PCV-${String(prev.length + 1).padStart(3, "0")}`,
        date,
        payee: payee.trim(),
        description: description.trim() || payee.trim(),
        amount: numeric,
        debitCode,
      },
      ...prev,
    ]);
    setPayee("");
    setDescription("");
    setAmount("");
  }

  const summary = useMemo(() => {
    const capitalizedVehicleSpend = vouchers
      .filter((v) => v.debitCode === COA.usedCarInventory)
      .reduce((sum, v) => sum + v.amount, 0);

    const operatingExpenses = vouchers
      .filter((v) => v.debitCode !== COA.usedCarInventory)
      .reduce((sum, v) => sum + v.amount, 0);

    const totalCashOut = capitalizedVehicleSpend + operatingExpenses;
    const cashBalance = openingCash - totalCashOut + carSales;
    const netProfit = carSales - carCogs - operatingExpenses;

    const totalAssets = cashBalance + capitalizedVehicleSpend;
    const totalEquity = openingCash + carCogs + netProfit;
    const diff = totalAssets - totalEquity;

    return {
      capitalizedVehicleSpend,
      operatingExpenses,
      cashBalance,
      netProfit,
      totalAssets,
      totalEquity,
      balanced: Math.abs(diff) < 0.01,
      diff,
    };
  }, [vouchers, openingCash, carSales, carCogs]);

  const fmt = (n: number) => n.toLocaleString("en-US");

  return (
    <main style={{ maxWidth: 960, margin: "0 auto", padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ marginBottom: 4 }}>Golden Trust Accounting</h1>
      <p style={{ color: "#555", marginTop: 0 }}>Petty Cash → Monthly SOPL & SOFP (Demo Mode)</p>

      <section style={{ marginBottom: 24, padding: 16, border: "1px solid #ddd", borderRadius: 8 }}>
        <h2 style={{ marginTop: 0 }}>New Petty Cash Voucher</h2>
        <form onSubmit={addVoucher} style={{ display: "grid", gap: 10, gridTemplateColumns: "1fr 1fr" }}>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          <input placeholder="Payee" value={payee} onChange={(e) => setPayee(e.target.value)} required />
          <select value={debitCode} onChange={(e) => setDebitCode(e.target.value)}>
            {EXPENSE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
          <input
            type="number"
            min="1"
            placeholder="Amount (MMK)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
          <input
            style={{ gridColumn: "1 / -1" }}
            placeholder="Description / Memo"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <button type="submit" style={{ gridColumn: "1 / -1", padding: "10px 14px", cursor: "pointer" }}>
            Post Voucher (Cr 200-1001 Petty Cash)
          </button>
        </form>
      </section>

      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "1fr 1fr", marginBottom: 24 }}>
        <section style={{ padding: 16, border: "1px solid #ddd", borderRadius: 8 }}>
          <h2 style={{ marginTop: 0 }}>SOPL (Profit & Loss)</h2>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <tbody>
              <tr><td>100-1001 · Used Car Sales</td><td align="right">{fmt(carSales)}</td></tr>
              <tr><td>300-1001 · Vehicle COGS</td><td align="right">({fmt(carCogs)})</td></tr>
              <tr><td>600-xxxx · Operating Expenses</td><td align="right">({fmt(summary.operatingExpenses)})</td></tr>
              <tr style={{ fontWeight: 700, borderTop: "1px solid #333" }}>
                <td>Net Profit / (Loss)</td>
                <td align="right">{fmt(summary.netProfit)}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section style={{ padding: 16, border: "1px solid #ddd", borderRadius: 8 }}>
          <h2 style={{ marginTop: 0 }}>
            SOFP (Balance Sheet){" "}
            <span
              style={{
                fontSize: 12,
                padding: "2px 8px",
                borderRadius: 999,
                background: summary.balanced ? "#dcfce7" : "#fee2e2",
                color: summary.balanced ? "#166534" : "#991b1b",
              }}
            >
              {summary.balanced ? "Balanced" : `Diff: ${fmt(summary.diff)}`}
            </span>
          </h2>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <tbody>
              <tr><td>200-1001 · Petty Cash / Cash</td><td align="right">{fmt(summary.cashBalance)}</td></tr>
              <tr><td>200-2001 · Vehicle Inventory</td><td align="right">{fmt(summary.capitalizedVehicleSpend)}</td></tr>
              <tr style={{ fontWeight: 700, borderTop: "1px solid #333" }}>
                <td>Total Assets</td>
                <td align="right">{fmt(summary.totalAssets)}</td>
              </tr>
              <tr><td>800-1001 · Capital & Opening Equity</td><td align="right">{fmt(openingCash + carCogs)}</td></tr>
              <tr><td>800-1003 · Current Period Profit</td><td align="right">{fmt(summary.netProfit)}</td></tr>
              <tr style={{ fontWeight: 700, borderTop: "1px solid #333" }}>
                <td>Total Equity</td>
                <td align="right">{fmt(summary.totalEquity)}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      <section style={{ padding: 16, border: "1px solid #ddd", borderRadius: 8 }}>
        <h2 style={{ marginTop: 0 }}>Posted Vouchers ({vouchers.length})</h2>
        {vouchers.length === 0 ? (
          <p style={{ color: "#777" }}>No vouchers posted yet.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>
                <th>ID</th><th>Date</th><th>Payee</th><th>Debit</th><th>Memo</th><th align="right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {vouchers.map((v) => (
                <tr key={v.id} style={{ borderBottom: "1px solid #eee" }}>
                  <td>{v.id}</td>
                  <td>{v.date}</td>
                  <td>{v.payee}</td>
                  <td>{v.debitCode}</td>
                  <td>{v.description}</td>
                  <td align="right">{fmt(v.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}

import { Pool } from "pg";
import { COA } from "./coa";

export type PaymentAccount =
  | typeof COA.pettyCash
  | typeof COA.cash
  | typeof COA.kbzBank
  | typeof COA.kbzPay
  | typeof COA.ayaPay
  | typeof COA.ayaBank
  | typeof COA.uabBank;

export interface JournalLineInput {
  account_code: string;
  vehicle_id?: string | null;
  debit: number;
  credit: number;
  memo?: string;
}

export async function postVehiclePurchase(
  pool: Pool,
  input: {
    vehicleId: string;
    entryDate: string; // YYYY-MM-DD
    paymentAccount: PaymentAccount;
    purchasePrice: number;
    buyCommission?: number;
    buyTravel?: number;
    buyHospitality?: number;
    initialRepair?: number;
  }
) {
  const totalCost =
    input.purchasePrice +
    (input.buyCommission ?? 0) +
    (input.buyTravel ?? 0) +
    (input.buyHospitality ?? 0) +
    (input.initialRepair ?? 0);

  const lines: JournalLineInput[] = [
    {
      account_code: COA.usedCarInventory,
      vehicle_id: input.vehicleId,
      debit: totalCost,
      credit: 0,
      memo: "Capitalized car purchase, commission, travel, hospitality & repair",
    },
    {
      account_code: input.paymentAccount,
      vehicle_id: input.vehicleId,
      debit: 0,
      credit: totalCost,
      memo: "Vehicle acquisition settlement",
    },
  ];

  const { rows } = await pool.query<{ id: string }>(
    `SELECT post_journal_entry($1::date, 'vehicle_buy', $2::uuid, $3, $4::jsonb) AS id`,
    [input.entryDate, input.vehicleId, `Purchase vehicle ${input.vehicleId}`, JSON.stringify(lines)]
  );
  return rows[0].id;
}

export async function postPettyCashVoucher(
  pool: Pool,
  voucher: {
    id: string;
    voucherDate: string; // YYYY-MM-DD
    amount: number;
    expenseCode: string;
    vehicleId?: string | null;
    description: string;
  }
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const lines: JournalLineInput[] = [
      {
        account_code: voucher.expenseCode,
        vehicle_id: voucher.vehicleId ?? null,
        debit: voucher.amount,
        credit: 0,
        memo: voucher.description,
      },
      {
        account_code: COA.pettyCash,
        vehicle_id: voucher.vehicleId ?? null,
        debit: 0,
        credit: voucher.amount,
        memo: `Petty cash voucher ${voucher.id}`,
      },
    ];

    const { rows } = await client.query<{ journal_id: string }>(
      `SELECT post_journal_entry($1::date, 'petty_cash', $2::uuid, $3, $4::jsonb) AS journal_id`,
      [voucher.voucherDate, voucher.id, voucher.description, JSON.stringify(lines)]
    );

    const journalId = rows[0].journal_id;
    await client.query(
      `UPDATE petty_cash_vouchers SET status = 'posted', journal_id = $1 WHERE id = $2`,
      [journalId, voucher.id]
    );

    await client.query("COMMIT");
    return journalId;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function postVehicleSale(
  pool: Pool,
  sale: {
    vehicleId: string;
    saleDate: string; // YYYY-MM-DD
    receiptAccount: PaymentAccount;
    salePrice: number;
    sellCommission?: number;
    sellTravel?: number;
    sellHospitality?: number;
  }
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const { rows: costRows } = await client.query<{ cogs: string }>(
      `SELECT COALESCE(SUM(jl.debit - jl.credit), 0)::text AS cogs
       FROM journal_lines jl
       JOIN journal_entries je ON je.id = jl.journal_entry_id
       WHERE je.is_posted = TRUE AND jl.vehicle_id = $1 AND jl.account_code = $2`,
      [sale.vehicleId, COA.usedCarInventory]
    );
    const cogs = Number(costRows[0]?.cogs ?? 0);

    const lines: JournalLineInput[] = [
      { account_code: sale.receiptAccount, vehicle_id: sale.vehicleId, debit: sale.salePrice, credit: 0, memo: "Car sale proceeds" },
      { account_code: COA.usedCarRevenue, vehicle_id: sale.vehicleId, debit: 0, credit: sale.salePrice, memo: "Used car sales revenue" },
      { account_code: COA.vehiclePurchaseCogs, vehicle_id: sale.vehicleId, debit: cogs, credit: 0, memo: "Vehicle COGS relief" },
      { account_code: COA.usedCarInventory, vehicle_id: sale.vehicleId, debit: 0, credit: cogs, memo: "Clear vehicle inventory on sale" },
    ];

    const sellLines: Array<[string, number, string]> = [
      [COA.salesCommission, sale.sellCommission ?? 0, "Sell-side broker commission"],
      [COA.travellingExpense, sale.sellTravel ?? 0, "Sell-side travel expense"],
      [COA.customerEntertainment, sale.sellHospitality ?? 0, "Sell-side hospitality expense"],
    ];

    for (const [code, amt, memo] of sellLines) {
      if (amt > 0) {
        lines.push(
          { account_code: code, vehicle_id: sale.vehicleId, debit: amt, credit: 0, memo },
          { account_code: sale.receiptAccount, vehicle_id: sale.vehicleId, debit: 0, credit: amt, memo: `Paid: ${memo}` }
        );
      }
    }

    const { rows } = await client.query<{ journal_id: string }>(
      `SELECT post_journal_entry($1::date, 'vehicle_sell', $2::uuid, $3, $4::jsonb) AS journal_id`,
      [sale.saleDate, sale.vehicleId, `Sale of vehicle ${sale.vehicleId}`, JSON.stringify(lines)]
    );

    await client.query(
      `UPDATE vehicles SET status = 'sold', sale_date = $1::date, sale_price = $2 WHERE id = $3`,
      [sale.saleDate, sale.salePrice, sale.vehicleId]
    );

    await client.query("COMMIT");
    return { journalId: rows[0].journal_id, cogs };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

import ExcelJS from "exceljs";
import { dayIn, monthLabel, round2, shortDate } from "@/lib/format";
import type { MonthReport, TxnCategory } from "@/lib/monthReport";
import { inOut } from "@/lib/totals";
import { instalmentPaid } from "@/lib/statements";
import { RECEIVABLE_STATUS_LABEL, type AccountType } from "@/lib/types";

const MONEY = "#,##0.00;[Red]-#,##0.00";
const DATE = "d mmm yyyy";
const HEAD_FILL = "FF1F4E9E";
const TOTAL_FILL = "FFE8EEF9";
const GREY = "FF777777";

const TYPE_LABEL: Record<AccountType, string> = {
  bank: "Bank",
  cash: "Cash",
  savings: "Savings",
  fd: "Fixed deposit",
  credit_card: "Credit card",
  loan: "Loan",
};

/** A live formula with its value stored too, so previewers that don't calculate still show it. */
interface Calc {
  formula: string;
  result: number;
}
type Cell = string | number | Date | Calc | null;

interface Col {
  head: string;
  fmt?: typeof MONEY | typeof DATE;
  /** Add up this column in the total row. */
  total?: boolean;
}

const solid = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const asDate = (d: string | null | undefined) => (d ? new Date(d + "T00:00:00Z") : null);
const sum = (list: number[]) => round2(list.reduce((s, n) => s + n, 0));
const calc = (formula: string, result: number): Calc => ({ formula, result });

function valueOf(c: Cell): number {
  if (typeof c === "number") return c;
  return c && typeof c === "object" && "result" in c ? c.result : 0;
}

function newSheet(wb: ExcelJS.Workbook, name: string, widths: number[], orientation: "portrait" | "landscape" = "landscape") {
  const ws = wb.addWorksheet(name, { pageSetup: { paperSize: 9, orientation, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  return ws;
}

function heading(ws: ExcelJS.Worksheet, row: number, text: string) {
  ws.getCell(row, 1).value = text;
  ws.getCell(row, 1).font = { bold: true, size: 13 };
}

function note(ws: ExcelJS.Worksheet, row: number, text: string) {
  ws.getCell(row, 1).value = text;
  ws.getCell(row, 1).font = { italic: true, size: 10, color: { argb: GREY } };
}

function asTotal(cell: ExcelJS.Cell) {
  cell.font = { bold: true };
  cell.fill = solid(TOTAL_FILL);
  cell.border = { top: { style: "thin" } };
}

/** Writes a header at row `at`, the rows below it and a total row if any column has one. */
function table(ws: ExcelJS.Worksheet, at: number, cols: Col[], rows: Cell[][], empty: string) {
  cols.forEach((c, i) => {
    const cell = ws.getCell(at, i + 1);
    cell.value = c.head;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = solid(HEAD_FILL);
    cell.alignment = { vertical: "middle", horizontal: c.fmt === MONEY ? "right" : "left" };
  });
  const first = at + 1;
  if (!rows.length) {
    note(ws, first, empty);
    return { first, last: first, next: first + 1 };
  }
  rows.forEach((r, ri) =>
    r.forEach((v, i) => {
      const cell = ws.getCell(first + ri, i + 1);
      cell.value = v as ExcelJS.CellValue;
      if (cols[i].fmt) cell.numFmt = cols[i].fmt;
      if (cols[i].fmt === DATE) cell.alignment = { horizontal: "left" };
    }),
  );
  const last = at + rows.length;
  if (!cols.some((c) => c.total)) return { first, last, next: last + 1 };

  cols.forEach((c, i) => {
    const cell = ws.getCell(last + 1, i + 1);
    asTotal(cell);
    if (i === 0) cell.value = "Total";
    if (!c.total) return;
    const letter = ws.getColumn(i + 1).letter;
    cell.value = calc(`SUM(${letter}${first}:${letter}${last})`, sum(rows.map((r) => valueOf(r[i])))) as ExcelJS.CellValue;
    cell.numFmt = MONEY;
  });
  return { first, last, next: last + 2 };
}

export function buildMonthWorkbook(r: MonthReport): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "My Expenses";
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  // Created in tab order; Summary is filled last because it points at the others.
  const summary = newSheet(wb, "Summary", [36, 20], "portrait");
  const accounts = newSheet(wb, "Accounts", [26, 15, 20, 16, 16, 16, 16, 16, 17]);
  const ledger = newSheet(wb, "Transactions", [14, 38, 20, 24, 24, 16]);
  const payments = newSheet(wb, "Payments", [30, 24, 14, 16, 16, 16, 14]);
  const owed = newSheet(wb, "Owed to me", [26, 34, 16, 16, 16, 14, 16]);

  const asAt = `${shortDate(r.today)} ${r.today.slice(0, 4)}`;

  // ------------------------------------------------------------ Accounts
  const accT = table(
    accounts,
    1,
    [
      { head: "Account" },
      { head: "Type" },
      { head: "Institution" },
      { head: "Opening", fmt: MONEY, total: true },
      { head: "In", fmt: MONEY, total: true },
      { head: "Out", fmt: MONEY, total: true },
      { head: r.isCurrent ? "Balance" : "Closing", fmt: MONEY, total: true },
      { head: "Credit limit", fmt: MONEY },
      { head: "Available credit", fmt: MONEY },
    ],
    r.accounts.map((x, i) => {
      const row = i + 2;
      const limit = x.account.type === "credit_card" ? x.account.credit_limit : null;
      return [
        x.account.name + (x.account.archived ? " (archived)" : ""),
        TYPE_LABEL[x.account.type],
        x.account.institution,
        x.opening,
        x.moneyIn,
        x.moneyOut,
        calc(`D${row}+E${row}-F${row}`, x.closing),
        limit,
        limit === null ? null : calc(`H${row}+G${row}`, round2(limit + x.closing)),
      ];
    }),
    "No accounts.",
  );
  accounts.views = [{ state: "frozen", xSplit: 1, ySplit: 1 }];

  // ------------------------------------------------------------ Transactions
  const txT = table(
    ledger,
    1,
    [
      { head: "Date", fmt: DATE },
      { head: "Description" },
      { head: "Category" },
      { head: "From" },
      { head: "To" },
      { head: "Amount", fmt: MONEY },
    ],
    r.txns.map((t) => [asDate(t.date), t.note || t.category, t.category, t.from, t.to, t.amount]),
    "No transactions this month.",
  );
  ledger.views = [{ state: "frozen", ySplit: 1 }];
  if (r.txns.length) ledger.autoFilter = { from: { row: 1, column: 1 }, to: { row: txT.last, column: 6 } };

  // ------------------------------------------------------------ Payments
  heading(payments, 1, "Card bills");
  const billT = table(
    payments,
    2,
    [
      { head: "Card" },
      { head: "Statement", fmt: DATE },
      { head: "Due", fmt: DATE },
      { head: "Bill", fmt: MONEY, total: true },
      { head: "Paid", fmt: MONEY, total: true },
      { head: "Remaining", fmt: MONEY, total: true },
      { head: "Status" },
    ],
    r.bills.map((b) => [
      b.card_name,
      asDate(b.statement_date),
      asDate(b.due_date),
      b.statement_balance,
      b.paid,
      b.remaining,
      b.status === "paid" ? "Paid" : b.status === "overdue" ? "Overdue" : b.status === "carried" ? "On next bill" : "Due",
    ]),
    "No card bills due.",
  );

  heading(payments, billT.next + 1, "Instalments");
  note(payments, billT.next + 2, "Once the statement is out, an instalment is part of that card bill. Don't add the two together.");
  const planT = table(
    payments,
    billT.next + 3,
    [
      { head: "Plan" },
      { head: "Card" },
      { head: "Due", fmt: DATE },
      { head: "Amount", fmt: MONEY, total: true },
      { head: "Instalment" },
      { head: "Status" },
    ],
    r.instalments.map((i) => [
      i.plan.name,
      i.card.name,
      asDate(i.due_date),
      i.amount,
      `${i.no} of ${i.plan.months}`,
      instalmentPaid(i) ? "Paid" : "To pay",
    ]),
    "No instalments due.",
  );

  heading(payments, planT.next + 1, "Fixed payments");
  const names = new Map(r.accounts.map((x) => [x.account.id, x.account.name]));
  table(
    payments,
    planT.next + 2,
    [
      { head: "Payment" },
      { head: "Usually paid with" },
      { head: "Due", fmt: DATE },
      { head: "Amount", fmt: MONEY, total: true },
      { head: "Paid", fmt: MONEY, total: true },
      { head: "Remaining", fmt: MONEY, total: true },
      { head: "Status" },
    ],
    r.checklist.map((i) => [
      i.name,
      i.pay_from_account_id ? names.get(i.pay_from_account_id) ?? "" : "",
      i.due_day ? asDate(dayIn(r.ym, i.due_day)) : null,
      i.amount,
      i.mark ? i.amount : 0,
      i.mark ? 0 : i.amount,
      i.mark ? "Paid" : "To pay",
    ]),
    "No fixed payments.",
  );

  // ------------------------------------------------------------ Owed to me
  note(owed, 1, `Still outstanding on ${asAt}.`);
  table(
    owed,
    2,
    [
      { head: "Who" },
      { head: "For" },
      { head: "Amount", fmt: MONEY, total: true },
      { head: "Received", fmt: MONEY, total: true },
      { head: "Outstanding", fmt: MONEY, total: true },
      { head: "Status" },
      { head: "Expected", fmt: DATE },
    ],
    r.receivables.map((x) => [
      x.who,
      x.description,
      x.amount,
      x.received,
      x.outstanding,
      RECEIVABLE_STATUS_LABEL[x.shown_status],
      asDate(x.expected_date),
    ]),
    "Nobody owes you anything.",
  );
  owed.views = [{ state: "frozen", ySplit: 2 }];

  // ------------------------------------------------------------ Summary
  let row = 1;
  const line = (label: string, value: number | Calc, isTotal = false) => {
    const [a, b] = [summary.getCell(row, 1), summary.getCell(row, 2)];
    a.value = label;
    b.value = value as ExcelJS.CellValue;
    b.numFmt = MONEY;
    if (isTotal) [a, b].forEach(asTotal);
    return row++;
  };
  const total = (c: TxnCategory) => sum(r.txns.filter((t) => t.category === c).map((t) => t.amount));
  const byCategory = (c: TxnCategory) =>
    calc(`SUMIFS(Transactions!$F$${txT.first}:$F$${txT.last},Transactions!$C$${txT.first}:$C$${txT.last},"${c}")`, total(c));
  const byType = (type: AccountType) =>
    calc(
      `SUMIFS(Accounts!$G$${accT.first}:$G$${accT.last},Accounts!$B$${accT.first}:$B$${accT.last},"${TYPE_LABEL[type]}")`,
      sum(r.accounts.filter((x) => x.account.type === type).map((x) => x.closing)),
    );

  summary.getCell(row, 1).value = monthLabel(r.ym);
  summary.getCell(row, 1).font = { bold: true, size: 18 };
  row++;
  note(summary, row, `Amounts in LKR. Exported ${asAt}.`);
  row += 2;

  // Same rules as In / Out on Home, for the calendar month instead of the pay cycle.
  const { out: moneyOut, left: monthLeft } = inOut(r.txns, r.instalmentsBilled);
  heading(summary, row++, "Money in and out");
  const inRow = line("Money in", byCategory("Income"));
  const outFirst = line("Fixed payments", byCategory("Fixed payment"));
  line("Other spending", byCategory("Other spending"));
  line("Instalments", r.instalmentsBilled);
  const outLast = line("Loan payments", byCategory("Loan payment"));
  const outRow = line("Money out", calc(`SUM(B${outFirst}:B${outLast})`, moneyOut), true);
  line("Left", calc(`B${inRow}-B${outRow}`, monthLeft), true);
  line("Card payments (not in money out: the purchases already are)", byCategory("Card payment"));
  row++;

  heading(summary, row++, r.isCurrent ? "Balances so far" : "Balances at month end");
  const posFirst = line("Bank accounts", byType("bank"));
  line("Cash", byType("cash"));
  line("Savings", byType("savings"));
  line("Fixed deposits", byType("fd"));
  line("Credit cards", byType("credit_card"));
  const posLast = line("Loans", byType("loan"));
  const worth = sum(r.accounts.map((x) => x.closing));
  const worthRow = line("Net balance", calc(`SUM(B${posFirst}:B${posLast})`, worth), true);
  if (r.isCurrent) {
    const left = sum(r.checklist.filter((i) => !i.mark).map((i) => i.amount));
    const leftRow = line("Fixed payments still to pay", -left);
    line("Net position", calc(`B${worthRow}+B${leftRow}`, round2(worth - left)), true);
  }

  return wb;
}

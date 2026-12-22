import { loadAccounts, loadInstalmentMarks, loadPlans, type DB } from "@/lib/data";
import { currentMonth, monthRange, round2, todayColombo } from "@/lib/format";
import { loadChecklist, loadReceivables, type ChecklistItem, type ReceivableView } from "@/lib/reminders";
import { dueStatementMonths, ensureStatements, instalmentsDueIn, instalmentsInMonth, type InstalmentDue, type StatementView } from "@/lib/statements";
import type { Account, InstalmentPlan, Txn } from "@/lib/types";

/** How a transaction counts in the month. `inOut` in totals.ts adds them up. */
export type TxnCategory =
  | "Income"
  | "Fixed payment"
  | "Other spending"
  | "Instalment purchase" // on a plan: the monthly instalment counts instead
  | "Instalment interest" // part of the monthly instalment
  | "Card payment" // not money out: the purchases on the card already are
  | "Loan payment"
  | "Transfer"
  | "Adjustment";

export interface ReportTxn extends Txn {
  category: TxnCategory;
  from: string;
  to: string;
}

export interface ReportAccount {
  account: Account;
  opening: number;
  moneyIn: number;
  moneyOut: number;
  closing: number;
}

export interface MonthReport {
  ym: string;
  today: string;
  isCurrent: boolean;
  txns: ReportTxn[]; // oldest first
  accounts: ReportAccount[];
  /** Instalments billed on this month's statements. */
  instalmentsBilled: number;
  bills: StatementView[];
  instalments: InstalmentDue[];
  checklist: ChecklistItem[];
  receivables: ReceivableView[];
}

const PAGE = 1000; // Supabase returns at most this many rows per request

/** Every transaction dated on or after `start` (and before `end`, if given), oldest first. */
export async function loadTxnsFrom(supabase: DB, start: string, end = "9999-12-31"): Promise<Txn[]> {
  const out: Txn[] = [];
  for (let at = 0; ; at += PAGE) {
    const { data, error } = await supabase
      .from("transactions")
      .select("*")
      .gte("date", start)
      .lt("date", end)
      .order("date")
      .order("created_at")
      .order("id")
      .range(at, at + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Txn[];
    out.push(...rows.map((t) => ({ ...t, amount: Number(t.amount) })));
    if (rows.length < PAGE) return out;
  }
}

export function categorise(t: Txn, byId: Map<string, Account>, plans: InstalmentPlan[]): TxnCategory {
  if (t.kind === "income") return "Income";
  if (t.kind === "adjustment") return "Adjustment";
  if (t.kind === "transfer") {
    const to = t.to_account_id ? byId.get(t.to_account_id)?.type : undefined;
    return to === "credit_card" ? "Card payment" : to === "loan" ? "Loan payment" : "Transfer";
  }
  if (t.recurring_item_id) return "Fixed payment";
  if (t.instalment_plan_id) return "Instalment interest";
  return plans.some((p) => p.purchase_txn_id === t.id) ? "Instalment purchase" : "Other spending";
}

/**
 * Each account's movement in the month. Works back from today's balance:
 * `txns` must hold every transaction from the start of the month onwards.
 */
export function accountMovements(accounts: Account[], txns: Txn[], ym: string, isCurrent: boolean): ReportAccount[] {
  const { end } = monthRange(ym);
  const out: ReportAccount[] = [];
  for (const a of accounts) {
    let moneyIn = 0;
    let moneyOut = 0;
    let after = 0; // change after the month ended
    for (const t of txns) {
      const into = t.to_account_id === a.id;
      if (!into && t.from_account_id !== a.id) continue;
      if (t.date >= end) after += into ? t.amount : -t.amount;
      else if (into) moneyIn += t.amount;
      else moneyOut += t.amount;
    }
    moneyIn = round2(moneyIn);
    moneyOut = round2(moneyOut);
    const closing = round2(a.balance! - after);
    const opening = round2(closing - moneyIn + moneyOut);
    const moved = moneyIn > 0 || moneyOut > 0;
    if (a.opening_date >= end && !moved) continue; // not open yet
    // Home leaves archived accounts out of today's totals; in older months they may still have held money.
    if (a.archived && (isCurrent || (!moved && closing === 0))) continue;
    out.push({ account: a, opening, moneyIn, moneyOut, closing });
  }
  return out;
}

/** Everything that goes into the Excel export for month `ym` ("YYYY-MM"). */
export async function loadMonthReport(supabase: DB, ym: string): Promise<MonthReport> {
  const today = todayColombo();
  const isCurrent = ym === currentMonth();
  const { start, end } = monthRange(ym);

  // Statements first: they book any instalment interest the month should include.
  // Balances are read again after that, alongside the ledger they're compared with.
  const statements = await ensureStatements(supabase, await loadAccounts(supabase), today);
  const [accounts, all, plans, marks, checklist, receivables] = await Promise.all([
    loadAccounts(supabase, { includeArchived: true }),
    loadTxnsFrom(supabase, start),
    loadPlans(supabase),
    loadInstalmentMarks(supabase, dueStatementMonths(ym)),
    loadChecklist(supabase, ym),
    loadReceivables(supabase),
  ]);

  const byId = new Map(accounts.map((a) => [a.id, a]));
  const name = (id: string | null) => (id ? byId.get(id)?.name ?? "" : "");
  const cards = accounts.filter((a) => a.type === "credit_card" && !a.archived);

  return {
    ym,
    today,
    isCurrent,
    txns: all
      .filter((t) => t.date < end)
      .map((t) => ({ ...t, category: categorise(t, byId, plans), from: name(t.from_account_id), to: name(t.to_account_id) })),
    accounts: accountMovements(accounts, all, ym, isCurrent),
    instalmentsBilled: instalmentsInMonth(plans, ym),
    // Same as the Pay tab: bills due in the month, plus any unpaid ones in the current month.
    bills: statements
      .filter((s) => (s.due_date >= start && s.due_date < end) || (isCurrent && s.remaining > 0))
      .sort((a, b) => a.due_date.localeCompare(b.due_date)),
    instalments: instalmentsDueIn(ym, plans, cards, statements, marks),
    checklist,
    receivables: receivables.filter((r) => r.outstanding > 0),
  };
}

import { loadPlans, isMissingTable, type DB } from "@/lib/data";
import { lkr, monthRange, round2, shiftMonth } from "@/lib/format";
import { loadTxnsFrom } from "@/lib/monthReport";
import type { Reminder } from "@/lib/reminders";
import { billedThisMonth } from "@/lib/statements";
import type { Category, InstalmentPlan, Txn } from "@/lib/types";

/** All categories in display order, or null until migration 0005 is run. */
export async function loadCategories(supabase: DB): Promise<Category[] | null> {
  const { data, error } = await supabase.from("categories").select("*").order("sort_order").order("name");
  if (error) {
    if (isMissingTable(error)) return null;
    throw new Error(error.message);
  }
  return (data ?? []).map((c) => ({ ...c, budget: c.budget === null ? null : Number(c.budget) })) as Category[];
}

export interface SpendRow {
  category: Category | null; // null = uncategorised
  spent: number;
  before: number; // the month before
  /** Part of `spent` that is instalments rather than transactions in the month. */
  instalments: number;
}

export interface Spending {
  rows: SpendRow[]; // biggest first
  total: number;
  before: number;
}

type PlanCategory = (p: InstalmentPlan) => string | null;

/** Spending per category id ("" = none) in month `ym`. Instalments count as on Home: each month's share, not the price. */
export function spendByCategory(txns: Txn[], plans: InstalmentPlan[], planCategory: PlanCategory, ym: string) {
  const { start, end } = monthRange(ym);
  const purchases = new Set(plans.map((p) => p.purchase_txn_id).filter(Boolean));
  const spent = new Map<string, number>();
  const instalments = new Map<string, number>();
  const add = (m: Map<string, number>, id: string | null | undefined, n: number) => m.set(id ?? "", round2((m.get(id ?? "") ?? 0) + n));
  for (const t of txns) {
    if (t.kind !== "expense" || t.date < start || t.date >= end) continue;
    if (t.instalment_plan_id || purchases.has(t.id)) continue; // counted through the plan below
    add(spent, t.category_id, Number(t.amount));
  }
  for (const p of plans) {
    const n = billedThisMonth(p, ym);
    if (!n) continue;
    add(spent, planCategory(p), n);
    add(instalments, planCategory(p), n);
  }
  return { spent, instalments };
}

/** Where the money went in month `ym`, next to the month before. */
export async function loadSpending(supabase: DB, ym: string, categories: Category[]): Promise<Spending> {
  const prev = shiftMonth(ym, -1);
  const [txns, plans] = await Promise.all([
    loadTxnsFrom(supabase, monthRange(prev).start, monthRange(ym).end),
    loadPlans(supabase),
  ]);
  const ids = plans.map((p) => p.purchase_txn_id).filter((id): id is string => !!id);
  const bought = new Map<string, string | null>();
  if (ids.length) {
    const { data, error } = await supabase.from("transactions").select("id,category_id").in("id", ids);
    if (error) throw new Error(error.message);
    for (const t of data ?? []) bought.set(t.id, t.category_id);
  }
  const planCategory: PlanCategory = (p) => (p.purchase_txn_id ? bought.get(p.purchase_txn_id) : p.category_id) ?? null;

  const now = spendByCategory(txns, plans, planCategory, ym);
  const then = spendByCategory(txns, plans, planCategory, prev);
  const row = (id: string, category: Category | null): SpendRow => ({
    category,
    spent: now.spent.get(id) ?? 0,
    before: then.spent.get(id) ?? 0,
    instalments: now.instalments.get(id) ?? 0,
  });
  const rows = [...categories.map((c) => row(c.id, c)), row("", null)]
    .filter((r) => r.spent > 0 || r.before > 0 || (r.category?.budget && !r.category.hidden))
    .sort((a, b) => b.spent - a.spent || b.before - a.before);
  const sum = (k: "spent" | "before") => round2(rows.reduce((s, r) => s + r[k], 0));
  return { rows, total: sum("spent"), before: sum("before") };
}

export type BudgetState = "ok" | "close" | "over";

/** "close" from 80% of the budget; exactly on budget is still only "close". */
export function budgetState(spent: number, budget: number): BudgetState {
  return spent > budget ? "over" : spent >= budget * 0.8 ? "close" : "ok";
}

/** Home banners for budgets that are nearly or fully used. */
export function budgetReminders(rows: SpendRow[], ym: string, money: (n: number) => string = lkr): Reminder[] {
  const out: Reminder[] = [];
  for (const { category: c, spent } of rows) {
    if (!c?.budget || c.hidden) continue;
    const state = budgetState(spent, c.budget);
    if (state === "ok") continue;
    out.push({
      key: `budget-${c.id}`,
      tone: state === "over" ? "out" : "warn",
      title: state === "over" ? `${c.name} is over budget` : `${c.name} budget is nearly used`,
      body:
        state === "over"
          ? `${money(spent - c.budget)} over the ${money(c.budget)} limit.`
          : `${money(c.budget - spent)} left of ${money(c.budget)}.`,
      href: `/spending?month=${ym}`,
      push: false,
    });
  }
  return out.sort((a, b) => (a.tone === b.tone ? 0 : a.tone === "out" ? -1 : 1));
}

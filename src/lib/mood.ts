import { cache } from "react";
import { cycleOf, fixedInCycle, missedBefore, tickInCycle } from "@/lib/cycle";
import { loadAccounts } from "@/lib/data";
import { addDays, currentMonth, dayIn, round2, shiftMonth, todayColombo } from "@/lib/format";
import { loadTxnsFrom } from "@/lib/monthReport";
import { loadChecklist } from "@/lib/reminders";
import { readStatements } from "@/lib/statements";
import { createClient } from "@/lib/supabase/server";
import type { Account, Txn } from "@/lib/types";
import { nextPayments, type NextPayment } from "@/lib/upcoming";

/** The plant's stages, best to worst, plus "new" while there's no month to compare with. */
export type MoodKey = "blooming" | "growing" | "steady" | "thirsty" | "wilting" | "new";

export interface Mood {
  key: MoodKey;
  /** Net position now minus net position on `since`. */
  change: number;
  /** The same day last month. */
  since: string;
  /** Why the plant isn't in full bloom although net position has grown enough. */
  held?: string;
}

/**
 * How far net position moved, given every transaction after the day compared with.
 * Transfers only move money around, so they cancel out. Like Home, both ends take
 * off that pay cycle's fixed payments still to pay, so paying one early or late changes nothing.
 */
export function netChange(txns: Txn[], fixedLeftNow: number, lastMonthFixedTxnIds: Set<string>) {
  let moneyIn = 0;
  let moneyOut = 0;
  let adjusted = 0;
  let fixedLeftThen = 0;
  for (const t of txns) {
    const amount = Number(t.amount);
    if (t.kind === "income") moneyIn += amount;
    else if (t.kind === "expense") moneyOut += amount;
    else if (t.kind === "adjustment") adjusted += t.to_account_id ? amount : -amount;
    if (lastMonthFixedTxnIds.has(t.id)) fixedLeftThen += amount;
  }
  return { change: round2(moneyIn - moneyOut + adjusted - fixedLeftNow + fixedLeftThen), turnover: Math.max(moneyIn, moneyOut) };
}

/** Sized against a month's money, so the stages mean the same whatever you earn. */
export function moodFor(change: number, turnover: number): Exclude<MoodKey, "new"> {
  const r = change / Math.max(turnover, 1);
  if (r >= 0.2) return "blooming";
  if (r >= 0.05) return "growing";
  if (r > -0.05) return "steady";
  if (r > -0.2) return "thirsty";
  return "wilting";
}

/** What keeps the plant from full bloom: a card above 80% of its limit, or a bill that's overdue. */
export function holdBack(accounts: Account[], payments: NextPayment[]): string | undefined {
  const card = accounts.find((a) => a.type === "credit_card" && a.credit_limit && -a.balance! / a.credit_limit > 0.8);
  if (card) return `${card.name} is above 80% of its limit`;
  const late = payments.find((p) => p.overdue || p.late);
  return late && `${late.label} is overdue`;
}

/** Today's net position against the same day last month. Cached, so the layout and Home share one lookup. */
export const getMood = cache(async (): Promise<Mood> => {
  const ym = currentMonth();
  const prev = shiftMonth(ym, -1);
  const today = todayColombo();
  const since = dayIn(prev, Number(today.slice(8, 10)));
  const cycle = cycleOf(today);
  const before = cycleOf(since);
  const supabase = await createClient();
  const [first, txns, early, late, items, marks] = await Promise.all([
    supabase.from("accounts").select("opening_date").order("opening_date").limit(1),
    loadTxnsFrom(supabase, addDays(since, 1)),
    loadChecklist(supabase, cycle.months[0]),
    loadChecklist(supabase, cycle.months[1]),
    supabase.from("recurring_items").select("id,due_day"),
    supabase.from("recurring_marks").select("recurring_item_id,month,transaction_id").in("month", before.months.map((m) => `${m}-01`)),
  ]);
  if (first.error) throw new Error(first.error.message);
  if (items.error) throw new Error(items.error.message);
  if (marks.error) throw new Error(marks.error.message);
  const opened = first.data?.[0]?.opening_date as string | undefined;
  if (!opened || opened > since) return { key: "new", change: 0, since };

  // Late in March, "the same day last month" is 28 February, in the same cycle: what's unpaid now was unpaid then too.
  const sameCycle = before.start === cycle.start;
  const fixed = fixedInCycle(cycle, new Map([[cycle.months[0], early], [cycle.months[1], late]]));
  const fixedLeft = sameCycle ? 0 : fixed.filter((i) => !i.mark).reduce((s, i) => s + i.amount, 0);
  const dueDay = new Map((items.data ?? []).map((i) => [i.id as string, i.due_day as number | null]));
  const paidLater = new Set(
    (marks.data ?? [])
      .filter((m) => m.transaction_id && tickInCycle(before, (m.month as string).slice(0, 7), dueDay.get(m.recurring_item_id as string) ?? null))
      .map((m) => m.transaction_id as string),
  );
  const { change, turnover } = netChange(txns, fixedLeft, paidLater);
  const key = moodFor(change, turnover);
  if (key !== "blooming") return { key, change, since };

  const accounts = await loadAccounts(supabase);
  const missed = missedBefore(cycle, ym, ym === cycle.months[0] ? early : late);
  const held = holdBack(accounts, nextPayments(today, cycle, await readStatements(supabase, accounts, today), [...missed, ...fixed], [], []));
  return { key: held ? "growing" : key, change, since, held };
});

import { cache } from "react";
import { addDays, currentMonth, dayIn, monthRange, round2, shiftMonth, todayColombo } from "@/lib/format";
import { loadTxnsFrom } from "@/lib/monthReport";
import { loadChecklist } from "@/lib/reminders";
import { createClient } from "@/lib/supabase/server";
import type { Txn } from "@/lib/types";

/** The plant's stages, best to worst, plus "new" while there's no month to compare with. */
export type MoodKey = "blooming" | "growing" | "steady" | "thirsty" | "wilting" | "new";

export interface Mood {
  key: MoodKey;
  /** Net position now minus net position on `since`. */
  change: number;
  /** The same day last month. */
  since: string;
}

/**
 * How far net position moved, given every transaction after the day compared with.
 * Transfers only move money around, so they cancel out. Like Home, both ends take
 * off that month's fixed payments still to pay, so paying one early or late changes nothing.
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

/** Today's net position against the same day last month. Cached, so the layout and Home share one lookup. */
export const getMood = cache(async (): Promise<Mood> => {
  const ym = currentMonth();
  const prev = shiftMonth(ym, -1);
  const since = dayIn(prev, Number(todayColombo().slice(8, 10)));
  const supabase = await createClient();
  const [first, txns, checklist, marks] = await Promise.all([
    supabase.from("accounts").select("opening_date").order("opening_date").limit(1),
    loadTxnsFrom(supabase, addDays(since, 1)),
    loadChecklist(supabase, ym),
    supabase.from("recurring_marks").select("transaction_id").eq("month", monthRange(prev).start),
  ]);
  if (first.error) throw new Error(first.error.message);
  if (marks.error) throw new Error(marks.error.message);
  const opened = first.data?.[0]?.opening_date as string | undefined;
  if (!opened || opened > since) return { key: "new", change: 0, since };

  const fixedLeft = checklist.filter((i) => !i.mark).reduce((s, i) => s + i.amount, 0);
  const paidLater = new Set((marks.data ?? []).map((m) => m.transaction_id as string | null).filter((id): id is string => !!id));
  const { change, turnover } = netChange(txns, fixedLeft, paidLater);
  return { key: moodFor(change, turnover), change, since };
});

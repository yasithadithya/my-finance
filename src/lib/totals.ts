import { datesIn, statementMonthIn, type Cycle } from "@/lib/cycle";
import { addDays, dayIn, daysBetween, round2, shiftMonth } from "@/lib/format";
import type { TxnCategory } from "@/lib/monthReport";
import { billedThisMonth, interestThisMonth, unbilled, type StatementView } from "@/lib/statements";
import { isDebtType, type Account, type InstalmentPlan } from "@/lib/types";

export interface Part {
  key: string;
  label: string;
  value: number;
}

export interface Position {
  /** Adds up to `canSpend`. */
  counted: Part[];
  canSpend: number;
  /** Left out of `canSpend`. Together the two add up to `net`. */
  notCounted: Part[];
  net: number;
}

const sum = (n: number[]) => round2(n.reduce((s, x) => s + x, 0));

/**
 * What you can spend now, and your net position.
 *
 * Can spend = bank and cash, minus what each card needs this cycle, minus fixed payments still to pay.
 * Net position = every account in full, minus the same fixed payments.
 */
export function positionOf(accounts: Account[], plans: InstalmentPlan[], fixedLeft: number, cycle: Cycle, today: string): Position {
  const isSaving = (a: Account) => a.type === "savings" || a.type === "fd";
  const total = (list: Account[]) => sum(list.map((a) => a.balance!));

  const counted: Part[] = [{ key: "accounts", label: "Accounts", value: total(accounts.filter((a) => !isDebtType(a.type) && !isSaving(a))) }];
  const notCounted: Part[] = [];
  const savings = total(accounts.filter(isSaving));
  if (savings) notCounted.push({ key: "savings", label: "Savings / FD", value: savings });

  for (const card of accounts.filter((a) => a.type === "credit_card")) {
    const mine = plans.filter((p) => p.card_account_id === card.id);
    const ym = statementMonthIn(cycle, card.billing_day);
    const owed = Math.max(0, -card.balance!);
    const later = round2(Math.min(owed, sum(mine.map((p) => unbilled(p, ym)))));
    // Interest is booked on statement day; the card needs it from you this cycle either way.
    const booked = !!card.billing_day && dayIn(ym, card.billing_day) <= today;
    const interest = booked ? 0 : sum(mine.map((p) => interestThisMonth(p, ym)));
    const now = round2(owed - later + interest);
    if (now) counted.push({ key: card.id, label: card.name, value: -now });
    if (later) notCounted.push({ key: `${card.id}-later`, label: `${card.name}, later instalments`, value: -later });
    if (interest) notCounted.push({ key: `${card.id}-interest`, label: `${card.name}, interest not charged yet`, value: interest });
  }
  for (const loan of accounts.filter((a) => a.type === "loan" && a.balance! < 0)) {
    notCounted.push({ key: loan.id, label: loan.name, value: loan.balance! });
  }
  if (fixedLeft) counted.push({ key: "fixed", label: "Fixed still to pay", value: -fixedLeft });

  const canSpend = sum(counted.map((p) => p.value));
  return { counted, canSpend, notCounted, net: round2(canSpend + sum(notCounted.map((p) => p.value))) };
}

/** What you can spend each day until payday, today included. Rounded down; null when there's nothing to share out. */
export function allowanceOf(canSpend: number, cycle: Cycle, today: string): { perDay: number; days: number } | null {
  const days = daysBetween(today, cycle.next);
  const perDay = Math.floor(canSpend / days);
  return perDay > 0 ? { perDay, days } : null;
}

/** Card usage: amber from 70%, red from 90%. */
export const usageLevel = (pct: number): "ok" | "high" | "critical" => (pct >= 90 ? "critical" : pct >= 70 ? "high" : "ok");

export interface CardUse {
  owed: number;
  /** Share of the limit used, in %. Above 100 when over the limit; null without a limit. */
  pct: number | null;
  /** Credit remaining; negative when over the limit. */
  left: number | null;
  /** Still to pay on the newest bill. */
  billed: number;
  /** Spent since that bill. */
  fresh: number;
  /** Instalments the bank holds but hasn't billed. */
  later: number;
}

/** Where a card stands: owed = billed + new spending + later instalments. */
export function cardUse(card: Account, plans: InstalmentPlan[], bill: StatementView | undefined, today: string): CardUse {
  const ym = today.slice(0, 7);
  const lastStatement = card.billing_day && dayIn(ym, card.billing_day) > today ? shiftMonth(ym, -1) : ym;
  const owed = Math.max(0, -card.balance!);
  const later = Math.min(owed, sum(plans.filter((p) => p.card_account_id === card.id).map((p) => unbilled(p, lastStatement))));
  const billed = Math.min(round2(owed - later), bill?.remaining ?? 0);
  const limit = card.credit_limit;
  return {
    owed,
    pct: limit ? Math.round((owed / limit) * 100) : null,
    left: limit ? round2(limit - owed) : null,
    billed,
    fresh: round2(owed - later - billed),
    later,
  };
}

/** Instalments on the statements made during the cycle, each on its statement day. */
export function instalmentsInCycle(plans: InstalmentPlan[], cards: Account[], cycle: Cycle): { date: string; amount: number }[] {
  return plans.flatMap((p) => {
    const day = cards.find((c) => c.id === p.card_account_id)?.billing_day;
    const dates = day ? datesIn(cycle, day) : [`${cycle.months[1]}-01`];
    return dates.map((date) => ({ date, amount: billedThisMonth(p, date.slice(0, 7)) })).filter((i) => i.amount > 0);
  });
}

/** Categories that count as money out. Card payments don't: the purchases they pay for already did. */
const OUT: TxnCategory[] = ["Fixed payment", "Other spending", "Loan payment"];

/** Money out for every day of the cycle. Adds up to the `out` of `inOut`. */
export function dailyOut(txns: { date: string; category: TxnCategory; amount: number }[], instalments: { date: string; amount: number }[], cycle: Cycle) {
  const byDay = new Map<string, number>();
  for (const x of [...txns.filter((t) => OUT.includes(t.category)), ...instalments]) byDay.set(x.date, (byDay.get(x.date) ?? 0) + x.amount);
  return Array.from({ length: daysBetween(cycle.start, cycle.next) }, (_, i) => {
    const date = addDays(cycle.start, i);
    return { date, amount: round2(byDay.get(date) ?? 0) };
  });
}

/** In, out and what's left. A purchase on instalments counts only the instalments billed, not its price. */
export function inOut(txns: { category: TxnCategory; amount: number }[], instalments: number) {
  const moneyIn = sum(txns.filter((t) => t.category === "Income").map((t) => t.amount));
  const out = round2(sum(txns.filter((t) => OUT.includes(t.category)).map((t) => t.amount)) + instalments);
  return { moneyIn, out, left: round2(moneyIn - out) };
}

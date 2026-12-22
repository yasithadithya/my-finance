import { addDays, dayIn, shiftMonth } from "@/lib/format";
import type { ChecklistItem } from "@/lib/reminders";

/** Payday. A pay cycle runs from this day to the day before it next month. */
export const PAY_DAY = 30;

export interface Cycle {
  /** Payday: the 30th, or the last day of February. */
  start: string;
  /** Last day, inclusive. */
  end: string;
  /** Next payday: the day after `end`. */
  next: string;
  /** The two calendar months it touches ("YYYY-MM"), earlier one first. */
  months: [string, string];
}

function cycleFrom(ym: string): Cycle {
  const nextYm = shiftMonth(ym, 1);
  const next = dayIn(nextYm, PAY_DAY);
  return { start: dayIn(ym, PAY_DAY), end: addDays(next, -1), next, months: [ym, nextYm] };
}

/** The pay cycle that `date` ("YYYY-MM-DD") falls in. */
export function cycleOf(date: string): Cycle {
  const ym = date.slice(0, 7);
  return cycleFrom(date >= dayIn(ym, PAY_DAY) ? ym : shiftMonth(ym, -1));
}

export const nextCycle = (c: Cycle): Cycle => cycleFrom(c.months[1]);

export const inCycle = (c: Cycle, date: string) => date >= c.start && date <= c.end;

/** The dates a monthly day (a due day, a statement day) lands on in the cycle: usually one, around February none or two. */
export const datesIn = (c: Cycle, day: number): string[] => c.months.map((m) => dayIn(m, day)).filter((d) => inCycle(c, d));

/** The month of the last statement made by the end of the cycle. */
export const statementMonthIn = (c: Cycle, billingDay: number | null): string =>
  !billingDay || dayIn(c.months[1], billingDay) <= c.end ? c.months[1] : c.months[0];

/** Whether the tick for calendar month `ym` belongs to this cycle. Payments without a due day go with the later month. */
export const tickInCycle = (c: Cycle, ym: string, dueDay: number | null) =>
  dueDay ? c.months.includes(ym) && inCycle(c, dayIn(ym, dueDay)) : ym === c.months[1];

/** A fixed payment on its day; null when it has no due day. */
export type FixedPayment = ChecklistItem & { date: string | null };

/** On the last days of a month: unpaid fixed payments from earlier in it, which belong to the cycle that just ended. */
export const missedBefore = (c: Cycle, ym: string, checklist: ChecklistItem[]): FixedPayment[] =>
  checklist.flatMap((i) => {
    const date = i.due_day && dayIn(ym, i.due_day);
    return !i.mark && date && date < c.start ? [{ ...i, date }] : [];
  });

/** Fixed payments that fall in the cycle, given each calendar month's checklist. */
export function fixedInCycle(c: Cycle, checklists: Map<string, ChecklistItem[]>): FixedPayment[] {
  return c.months.flatMap((ym) =>
    (checklists.get(ym) ?? [])
      .filter((i) => tickInCycle(c, ym, i.due_day))
      .map((i) => ({ ...i, date: i.due_day ? dayIn(ym, i.due_day) : null })),
  );
}

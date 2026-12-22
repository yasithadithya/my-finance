import { nextCycle, type Cycle, type FixedPayment } from "@/lib/cycle";
import type { InstalmentDue, StatementView } from "@/lib/statements";

export interface NextPayment {
  key: string;
  label: string;
  amount: number;
  /** null: any day this cycle. */
  date: string | null;
  overdue: boolean;
  /** The part of a card's new bill that was already due on the bill before it. */
  late?: { amount: number; since: string };
  /** Opens this payment on the Pay tab. */
  href: string;
}

/** Links to a payment on the Pay tab for month `ym`, with its form open. */
const payHref = (ym: string, id: string) => `/pay?month=${ym}&open=${id}`;

/**
 * Everything still unpaid up to the end of the next cycle, soonest first (so overdue ones lead).
 */
export function nextPayments(
  today: string,
  cycle: Cycle,
  statements: StatementView[],
  fixed: FixedPayment[],
  /** Next cycle's. Those without a due day aren't due yet, so they stay out. */
  nextFixed: FixedPayment[],
  instalments: InstalmentDue[],
): NextPayment[] {
  const until = nextCycle(cycle).end;
  const out: NextPayment[] = [];
  const add = (key: string, label: string, amount: number, date: string | null, href: string, late?: NextPayment["late"]) =>
    out.push({ key, label, amount, date, overdue: !!date && date < today, href, late });

  for (const s of statements) {
    if (s.remaining > 0) add(s.id, `${s.card_name} bill`, s.remaining, s.due_date, payHref(today.slice(0, 7), s.id), s.late);
  }
  // Once the statement is out, the instalment is part of that bill.
  for (const i of instalments) {
    if (i.bill || i.mark || !i.due_date || i.due_date < cycle.start || i.due_date > until) continue;
    add(`${i.plan.id}-${i.due_date}`, `${i.plan.name} instalment`, i.amount, i.due_date, payHref(i.due_date.slice(0, 7), i.plan.id));
  }
  // A fixed payment shows once, on its earliest unpaid day.
  const listed = new Set<string>();
  for (const f of [...fixed, ...nextFixed.filter((i) => i.date)]) {
    if (f.mark || listed.has(f.id)) continue;
    listed.add(f.id);
    add(`${f.id}-${f.date}`, f.name, f.amount, f.date, payHref(f.date?.slice(0, 7) ?? cycle.months[1], f.id));
  }
  return out.sort((a, b) => Number(!!b.late) - Number(!!a.late) || (a.date ?? cycle.end).localeCompare(b.date ?? cycle.end));
}

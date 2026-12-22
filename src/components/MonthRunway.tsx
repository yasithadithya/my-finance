import Link from "next/link";
import { addDays, dayIn, daysBetween, lkr, shiftMonth, shortDate } from "@/lib/format";
import type { FixedPayment } from "@/lib/cycle";
import type { InstalmentDue, StatementView } from "@/lib/statements";
import type { Account } from "@/lib/types";

type Tone = "in" | "out" | "warn" | "muted";
interface Event {
  date: string;
  label: string;
  amount?: number;
  kind: "bill" | "fixed" | "statement";
  tone: Tone;
  done: boolean;
  /** An unpaid bill that's now part of the next one. */
  carried?: boolean;
}

const BG: Record<Tone, string> = { in: "bg-in", out: "bg-out", warn: "bg-warn", muted: "bg-muted" };

/** Card bills and fixed payments from `start` to `end`, laid out on a strip of days. */
export default function MonthRunway({
  start: first,
  end: last,
  href,
  today,
  bills,
  fixed,
  cards = [],
  instalments = [],
}: {
  start: string;
  /** Inclusive. */
  end: string;
  href: string;
  today: string;
  bills: StatementView[];
  fixed: FixedPayment[];
  /** Credit cards: their statement day is marked with a hollow diamond. */
  cards?: Pick<Account, "name" | "billing_day">[];
  /** Instalments due this month (those already on a bill are shown with the bill). */
  instalments?: InstalmentDue[];
}) {
  const n = daysBetween(first, last) + 1;
  const dayNo = (d: string) => daysBetween(first, d) + 1; // 1…n

  const events: Event[] = [];
  for (const b of bills) {
    if (b.due_date < first || b.due_date > last) continue;
    const done = b.status === "paid";
    const tone: Tone = done ? "in" : b.status !== "due" ? "out" : b.days_left <= 7 ? "warn" : "muted";
    events.push({ date: b.due_date, label: `${b.card_name} bill`, amount: done ? b.statement_balance : b.carried?.amount ?? b.remaining, kind: "bill", tone, done, carried: !!b.carried });
  }
  for (const i of instalments) {
    if (i.bill || !i.due_date || i.due_date < first || i.due_date > last) continue;
    const done = !!i.mark;
    const tone: Tone = done ? "in" : i.due_date < today ? "out" : "muted";
    events.push({ date: i.due_date, label: `${i.plan.name} instalment`, amount: i.amount, kind: "bill", tone, done });
  }
  for (const i of fixed) {
    const date = i.date;
    if (!date) continue;
    const done = !!i.mark;
    const tone: Tone = done ? "in" : date < today ? "out" : "muted";
    events.push({ date, label: i.name, amount: i.amount, kind: "fixed", tone, done });
  }
  for (const c of cards) {
    if (!c.billing_day) continue;
    for (let ym = first.slice(0, 7); ym <= last.slice(0, 7); ym = shiftMonth(ym, 1)) {
      const date = dayIn(ym, c.billing_day);
      if (date < first || date > last) continue;
      events.push({ date, label: `${c.name} statement`, kind: "statement", tone: "muted", done: date < today });
    }
  }
  // Paid ones first within a day, so an unpaid marker is drawn on top.
  events.sort((a, b) => a.date.localeCompare(b.date) || Number(b.done) - Number(a.done));

  const eventDays = new Set(events.map((e) => dayNo(e.date)));
  const todayDay = dayNo(today); // below 1 or above n when today is outside the strip
  const open = events.filter((e) => !e.done && !e.carried);
  const next = open.find((e) => e.date >= today) ?? open[0];
  const pos = (d: string) => `${((dayNo(d) - 0.5) / n) * 100}%`;

  return (
    <div>
      <Link href={href} aria-label="Open the Pay checklist" className="block">
        <div className="runway" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }} aria-hidden>
          {Array.from({ length: n }, (_, i) => {
            const d = i + 1;
            const cls = d === todayDay ? "today" : d < todayDay ? "past" : "";
            return <span key={addDays(first, i)} className={`day ${cls} ${eventDays.has(d) ? "event" : ""}`} />;
          })}
        </div>
        <div className="runway-marks" aria-hidden>
          {events.map((e, i) => (
            <span
              key={i}
              className={`mark ${e.kind === "statement" ? "statement" : e.kind === "fixed" ? `fixed ${BG[e.tone]}` : BG[e.tone]}`}
              style={{ left: pos(e.date) }}
            />
          ))}
        </div>
      </Link>

      <div className="flex items-baseline justify-between gap-3 text-xs text-muted">
        <span className="num shrink-0">{shortDate(first)}</span>
        {next ? (
          <span className="min-w-0 text-center">
            Next: <span className="text-text">{next.label}</span>
            {next.amount !== undefined && <span className="num"> {lkr(next.amount)}</span>} on {shortDate(next.date)}
          </span>
        ) : (
          <span className="text-center">{events.length ? "Nothing else due this month" : "No bills or fixed payments dated this month"}</span>
        )}
        <span className="num shrink-0">{shortDate(last)}</span>
      </div>

      {events.length > 0 && (
        <ul className="sr-only">
          {events.map((e, i) => (
            <li key={i}>
              {e.kind === "statement"
                ? `${e.label}, ${shortDate(e.date)}`
                : `${e.label}, ${lkr(e.amount)}, ${shortDate(e.date)}, ${e.done ? "paid" : e.carried ? "unpaid, now on the next bill" : e.tone === "out" ? "overdue" : "not paid yet"}`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

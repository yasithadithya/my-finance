"use client";

import { useState } from "react";
import { lkr0, shortDate } from "@/lib/format";

/**
 * Money out for each day of the pay cycle. Slide a finger across (or use the arrow keys) to read a day.
 * The strip below marks payday and the days something is due.
 */
export default function DailySpend({ days, today, due }: { days: { date: string; amount: number }[]; today: string; due: string[] }) {
  const n = days.length;
  const [at, setAt] = useState(Math.max(0, days.findIndex((d) => d.date === today)));
  const day = days[at];
  const max = Math.max(...days.map((d) => d.amount), 1);
  const center = (i: number) => `${((i + 0.5) / n) * 100}%`;
  const dueAt = [...new Set(due)].map((d) => days.findIndex((x) => x.date === d)).filter((i) => i >= 0);
  const notes = [at === 0 && "payday", due.includes(day.date) && "payment due"].filter(Boolean).join(", ");
  const name = `${shortDate(day.date)}${day.date === today ? " (today)" : ""}`;

  return (
    <div>
      <p className="num flex items-baseline justify-between gap-3 text-[0.8125rem] text-muted">
        <span>{name}{notes && `, ${notes}`}</span>
        <span className="shrink-0">Spent <span className="font-semibold text-text">{lkr0(day.amount)}</span></span>
      </p>
      <div className="daily" style={{ "--n": n } as React.CSSProperties}>
        {days.map((d, i) => (
          <span
            key={d.date}
            className={`bar ${i === at ? "on" : ""} ${d.amount > 0 ? "" : "none"}`}
            style={{ height: d.amount > 0 ? `${Math.max(6, (d.amount / max) * 100)}%` : undefined }}
            aria-hidden
          />
        ))}
        <input
          type="range"
          min={0}
          max={n - 1}
          value={at}
          onChange={(e) => setAt(Number(e.target.value))}
          aria-label="Spending by day"
          aria-valuetext={`${name}, spent ${lkr0(day.amount)}${notes && `, ${notes}`}`}
        />
      </div>
      <div className="runway-marks" aria-hidden>
        <span className="mark fixed bg-in" style={{ left: center(0) }} />
        {dueAt.map((i) => <span key={i} className="mark bg-muted" style={{ left: center(i) }} />)}
      </div>
      <div className="num flex items-center justify-between gap-3 text-xs text-muted">
        <span className="shrink-0">{shortDate(days[0].date)}</span>
        <span className="flex items-center gap-3" aria-hidden>
          <span className="flex items-center gap-1.5"><span className="h-[0.45rem] w-[0.45rem] rounded-full bg-in" />Payday</span>
          {dueAt.length > 0 && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rotate-45 rounded-[1.5px] bg-muted" />Due</span>}
        </span>
        <span className="shrink-0">{shortDate(days[n - 1].date)}</span>
      </div>
    </div>
  );
}

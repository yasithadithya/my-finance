import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { budgetReminders, loadCategories, loadSpending } from "@/lib/categories";
import { getMood, type Mood } from "@/lib/mood";
import { cycleOf, fixedInCycle, inCycle, missedBefore, nextCycle } from "@/lib/cycle";
import { loadAccounts, loadInstalmentMarks, loadPlans } from "@/lib/data";
import { categorise, loadTxnsFrom } from "@/lib/monthReport";
import { dueStatementMonths, ensureStatements, instalmentsDueIn, type StatementView } from "@/lib/statements";
import { allowanceOf, cardUse, dailyOut, inOut, instalmentsInCycle, positionOf, usageLevel, type CardUse } from "@/lib/totals";
import { nextPayments, type NextPayment } from "@/lib/upcoming";
import { buildReminders, loadChecklist, loadReceivables } from "@/lib/reminders";
import { currentMonth, lkr, lkr0, monthLabel, shortDate, todayColombo } from "@/lib/format";
import type { Account, Txn } from "@/lib/types";
import TxnRow from "@/components/TxnRow";
import Reminders, { StatusChip } from "@/components/Reminders";
import Amount from "@/components/Amount";
import Plant from "@/components/Plant";
import DailySpend from "@/components/DailySpend";
import MoreMenu from "@/components/MoreMenu";
import { Icon, ICONS } from "@/components/Icons";

export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = await createClient();
  const ym = currentMonth();
  const today = todayColombo();
  const monthName = monthLabel(ym).split(" ")[0];
  const cycle = cycleOf(today);
  const following = nextCycle(cycle);
  const months = [...cycle.months, following.months[1]]; // calendar months, for ticks and due dates

  const [allAccounts, recentRes, lists, receivables, plans, marks, categories, mood] = await Promise.all([
    loadAccounts(supabase, { includeArchived: true }),
    supabase.from("transactions").select("*").neq("kind", "adjustment").order("date", { ascending: false }).order("created_at", { ascending: false }).limit(3),
    Promise.all(months.map((m) => loadChecklist(supabase, m))),
    loadReceivables(supabase),
    loadPlans(supabase),
    loadInstalmentMarks(supabase, months.flatMap(dueStatementMonths)),
    loadCategories(supabase),
    getMood(),
  ]);
  const accounts = allAccounts.filter((a) => !a.archived);
  // Statements first: they book any instalment interest the cycle's totals should see.
  const statements = await ensureStatements(supabase, accounts, today);

  const byId = new Map(allAccounts.map((a) => [a.id, a]));
  const cards = accounts.filter((a) => a.type === "credit_card");
  const cycleTxns = (await loadTxnsFrom(supabase, cycle.start, cycle.next)).map((t) => ({ date: t.date, category: categorise(t, byId, plans), amount: t.amount }));
  const instalments = instalmentsInCycle(plans, cards, cycle);
  const totals = inOut(cycleTxns, instalments.reduce((t, i) => t + i.amount, 0));

  const budgets = categories?.some((c) => c.budget && !c.hidden) ? budgetReminders((await loadSpending(supabase, ym, categories)).rows, ym, lkr0) : [];
  // Card bills and fixed payments are under Next payments, so only the rest needs a banner.
  const reminders = [...buildReminders(today, [], [], receivables, lkr0), ...budgets];
  const latestBill = new Map<string, StatementView>();
  for (const s of statements) if (!latestBill.has(s.account_id)) latestBill.set(s.account_id, s); // newest first

  const checklists = new Map(months.map((m, i) => [m, lists[i]]));
  const fixed = fixedInCycle(cycle, checklists);
  const fixedLeft = fixed.filter((i) => !i.mark).reduce((t, i) => t + i.amount, 0);
  const { counted, canSpend, notCounted, net } = positionOf(accounts, plans, fixedLeft, cycle, today);

  const dueInstalments = months.flatMap((m) => instalmentsDueIn(m, plans, cards, statements, marks));
  const missed = missedBefore(cycle, ym, lists[months.indexOf(ym)]);
  const upcoming = nextPayments(today, cycle, statements, [...missed, ...fixed], fixedInCycle(following, checklists), dueInstalments);
  const allowance = allowanceOf(canSpend, cycle, today);
  const due = [
    ...statements.map((s) => s.due_date),
    ...dueInstalments.flatMap((i) => i.due_date ?? []),
    ...fixed.flatMap((i) => i.date ?? []),
  ].filter((d) => inCycle(cycle, d));

  return (
    <div className="page-in space-y-6">
      <section className="pt-[clamp(0.75rem,3vh,1.75rem)]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[0.9375rem] font-semibold text-muted">Can spend now</h1>
            {/* Seven figures need a smaller size to fit beside the plant. */}
            <p className={`hero-money mt-1.5 ${Math.abs(canSpend) >= 999_999.5 ? "text-[2.25rem]" : "text-[2.875rem]"} ${canSpend < 0 ? "text-out" : ""}`}>
              <Amount value={canSpend} whole track="can-spend" />
            </p>
          </div>
          <Plant mood={mood.key} />
        </div>
        {allowance && (
          <p className="num mt-1.5 text-[0.9375rem] text-muted">
            <span className="font-semibold text-text">{lkr0(allowance.perDay)} a day</span>{" "}
            {allowance.days === 1 ? "today, payday is tomorrow" : <>for {allowance.days} days, until payday <span className="whitespace-nowrap">on {shortDate(cycle.next)}</span></>}
          </p>
        )}

        <input type="checkbox" id="how" className="peer sr-only" aria-controls="how-breakdown" />
        <div className="mt-4 peer-checked:[&_.chev]:rotate-180 peer-focus-visible:[&_label]:outline-2 peer-focus-visible:[&_label]:outline-accent">
          <label htmlFor="how" className="tonal-pill cursor-pointer font-medium text-accent">
            See breakdown
            <Icon d={ICONS.chevronDown} size={14} className="chev transition-transform" />
          </label>
        </div>
        <div id="how-breakdown" className="num card mt-3 hidden p-4 text-[0.9375rem] peer-checked:block">
          <dl className="space-y-2.5">
            {counted.map((p) => <Line key={p.key} label={p.label} value={p.value} />)}
            <Line label="Can spend now" value={canSpend} total />
            {notCounted.length > 0 && (
              <>
                <div className="pt-3 text-[0.8125rem] font-semibold text-muted"><dt>Not counted</dt></div>
                {notCounted.map((p) => <Line key={p.key} label={p.label} value={p.value} />)}
              </>
            )}
            <Line label="Net position" value={net} total />
          </dl>
          <p className="mt-2 text-[0.8125rem] leading-snug text-muted">
            {MOOD_TITLE[mood.key]}. {moodLine(mood)}
            {mood.held && ` Not in full bloom because ${mood.held}.`}
          </p>
          <Link href="/debts" className="link mt-1 flex min-h-11 items-center">See debts</Link>
        </div>
      </section>

      {accounts.length === 0 && (
        <div className="card p-5 text-[0.9375rem]">
          No accounts yet. <Link href="/accounts/new" className="link">Add one</Link>
        </div>
      )}

      <section>
        <div className="section-head">
          <h2>Next payments</h2>
          <Link href="/pay">See all</Link>
        </div>
        <NextPayments items={upcoming} />
      </section>

      <Reminders items={reminders} />

      {cards.length > 0 && (
        <section>
          <div className="section-head">
            <h2>Cards</h2>
          </div>
          <ul className="ledger">
            {cards.map((c) => <CardRow key={c.id} card={c} bill={latestBill.get(c.id)} use={cardUse(c, plans, latestBill.get(c.id), today)} />)}
          </ul>
        </section>
      )}

      <section>
        <div className="section-head"><h2>This cycle</h2></div>
        <div className="panel">
          <div className="-mt-1.5 -mr-2 flex items-center justify-between gap-2">
            <h3 className="text-[0.9375rem] font-semibold">{shortDate(cycle.start)} – {shortDate(cycle.end)}</h3>
            <MoreMenu label="More for this cycle">
              {categories && (
                <Link href={`/spending?month=${ym}`}><Icon d={ICONS.pie} />{monthName} by category</Link>
              )}
              <a href={`/api/export?month=${ym}`}><Icon d={ICONS.download} />Export {monthName} to Excel</a>
            </MoreMenu>
          </div>
          <dl className="num mt-1 flex flex-wrap justify-between gap-x-3 gap-y-2">
            <Stat label="In" value={lkr0(totals.moneyIn)} tone="text-in" />
            <Stat label="Out" value={lkr0(-totals.out)} />
            <Stat label="Net" value={lkr0(totals.left)} tone={totals.left < 0 ? "text-out" : ""} />
          </dl>
          <div className="mt-5">
            <DailySpend days={dailyOut(cycleTxns, instalments, cycle)} today={today} due={due} />
          </div>
        </div>
      </section>

      <section>
        <div className="section-head">
          <h2>Recent</h2>
          <Link href="/transactions">See all</Link>
        </div>
        {(recentRes.data ?? []).length === 0 ? (
          <p className="card p-5 text-[0.9375rem] text-muted">Nothing yet. Tap + to add one.</p>
        ) : (
          <ul className="ledger">
            {(recentRes.data as Txn[]).map((t) => <TxnRow key={t.id} t={t} byId={byId} categories={categories} showDate />)}
          </ul>
        )}
      </section>
    </div>
  );
}

const MOOD_TITLE: Record<Mood["key"], string> = {
  blooming: "In full bloom",
  growing: "Growing well",
  steady: "Holding steady",
  thirsty: "Getting thirsty",
  wilting: "Wilting",
  new: "Just planted",
};

function moodLine({ key, change, since }: Mood): string {
  if (key === "new") return "It starts reacting once there's a month of history to compare with.";
  if (change === 0) return `Net position is the same as on ${shortDate(since)}.`;
  return `Net position is ${lkr0(Math.abs(change))} ${change > 0 ? "up" : "down"} since ${shortDate(since)}.`;
}

/** The next few unpaid bills, even when they fall in the next cycle. Every overdue one is shown. */
function NextPayments({ items }: { items: NextPayment[] }) {
  if (!items.length) return <p className="card p-5 text-[0.9375rem] text-muted">No unpaid bills.</p>;
  const shown = items.slice(0, Math.max(3, items.filter((p) => p.overdue || p.late).length));
  return (
    <ul className="ledger num">
      {shown.map((p) => (
        <li key={p.key} className="flex items-center justify-between gap-3 py-2.5 pr-3 pl-4">
          <span className="min-w-0">
            <span className="block text-[0.9375rem] font-medium">{p.label}</span>
            <span className={`block text-[0.8125rem] ${p.overdue ? "text-out" : "text-muted"}`}>
              {!p.date ? "Any day" : <>{p.overdue ? "Overdue since" : "Due"} <span className="whitespace-nowrap">{shortDate(p.date)}</span></>}
            </span>
            {p.late && (
              <span className="block text-[0.8125rem] text-out">{lkr0(p.late.amount)} of it overdue since {shortDate(p.late.since)}</span>
            )}
          </span>
          <span className="flex shrink-0 items-center gap-3">
            <span className="text-[0.9375rem] font-semibold">{lkr0(p.amount)}</span>
            <Link href={p.href} className="btn btn-tonal btn-sm" aria-label={`Pay ${p.label}`}>Pay</Link>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Line({ label, value, total = false }: { label: string; value: number; total?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${total ? "border-t border-line pt-2.5 font-semibold" : ""}`}>
      <dt className={`min-w-0 ${total ? "" : "text-muted"}`}>{label}</dt>
      <dd className={`shrink-0 ${value < 0 ? "text-out" : ""}`}>{lkr(value)}</dd>
    </div>
  );
}

function Stat({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <dt className="text-[0.75rem] font-medium text-muted">{label}</dt>
      <dd className={`whitespace-nowrap text-[0.875rem] font-semibold ${tone}`}>{value}</dd>
    </div>
  );
}

function CardRow({ card, bill, use }: { card: Account; bill?: StatementView; use: CardUse }) {
  const { owed, pct, left, billed, fresh, later } = use;
  const bar = { ok: "bg-muted", high: "bg-orange", critical: "bg-out" }[usageLevel(pct ?? 0)];
  return (
    <li>
      <Link href={`/accounts/${card.id}`} className="num block px-4 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[0.9375rem] font-semibold">{card.name}</span>
          {bill && <StatusChip status={bill.status} days={bill.days_left} />}
        </div>
        <div className="mt-1 flex flex-wrap justify-between gap-x-3 text-[0.8125rem]">
          <span>{pct === null ? `Owes ${lkr0(owed)}` : `${pct}% of limit used`}</span>
          {left !== null && <span className={left < 0 ? "text-out" : ""}>{left < 0 ? `${lkr0(-left)} over the limit` : `${lkr0(left)} credit left`}</span>}
        </div>
        {pct !== null && (
          <div className="meter mt-2">
            <span className={bar} style={{ width: `${Math.min(100, pct)}%` }} />
          </div>
        )}
        <p className="mt-2 text-[0.8125rem] text-muted">
          <span className="whitespace-nowrap">{lkr0(billed)} billed</span> +{" "}
          <span className="whitespace-nowrap">{lkr0(fresh)} new spending</span>
          {later > 0 && <> + <span className="whitespace-nowrap">{lkr0(later)} later instalments</span></>}
        </p>
      </Link>
    </li>
  );
}

import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { loadAccounts, loadInstalmentMarks, loadPlans } from "@/lib/data";
import {
  dueStatementMonths,
  ensureStatements,
  instalmentPaid,
  instalmentsDueIn,
  type InstalmentDue,
  type StatementView,
} from "@/lib/statements";
import { loadChecklist, type ChecklistItem } from "@/lib/reminders";
import { addDays, currentMonth, dayIn, lkr, monthLabel, monthRange, ordinal, shiftMonth, shortDate, todayColombo } from "@/lib/format";
import { accountOptions } from "@/lib/accountLook";
import { isDebtType, type Account } from "@/lib/types";
import { markInstalment, payStatement, tickRecurring, unmarkInstalment, untickRecurring } from "@/app/actions";
import { StatusChip } from "@/components/Reminders";
import Amount from "@/components/Amount";
import MonthRunway from "@/components/MonthRunway";
import ScrollTo from "@/components/ScrollTo";
import MonthNav from "@/components/MonthNav";
import PageHeader from "@/components/PageHeader";
import TaskCheck, { TaskBubble } from "@/components/TaskCheck";
import CommitButton from "@/components/CommitButton";
import Select from "@/components/Select";
import { ICONS } from "@/components/Icons";
import AmountInput from "@/components/AmountInput";

export const dynamic = "force-dynamic";

export default async function PayPage({ searchParams }: { searchParams: Promise<{ month?: string; open?: string }> }) {
  const sp = await searchParams;
  const now = currentMonth();
  const ym = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : now;
  const { start, end } = monthRange(ym);
  const today = todayColombo();

  const supabase = await createClient();
  const accounts = await loadAccounts(supabase);
  const [statements, checklist, plans, marks] = await Promise.all([
    ensureStatements(supabase, accounts, today),
    loadChecklist(supabase, ym),
    loadPlans(supabase),
    loadInstalmentMarks(supabase, dueStatementMonths(ym)),
  ]);

  // This month: every unpaid bill plus the ones due this month. Other months: bills due in that month.
  // A bill carried into the next statement has nothing left to pay, so it's never counted twice.
  const bills = statements
    .filter((s) => (s.due_date >= start && s.due_date < end) || (ym === now && s.remaining > 0))
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
  const cards = accounts.filter((a) => a.type === "credit_card");
  const cardsWithoutBill = cards.filter((c) => !bills.some((b) => b.account_id === c.id));
  const payFrom = accounts.filter((a) => !isDebtType(a.type));
  const byId = new Map(accounts.map((a) => [a.id, a]));

  const fixedLeft = checklist.filter((i) => !i.mark).reduce((s, i) => s + i.amount, 0);
  const fixedDone = checklist.filter((i) => i.mark).reduce((s, i) => s + i.amount, 0);
  const billsLeft = bills.reduce((s, b) => s + b.remaining, 0);

  // Instalments due this month. Once the statement is out the instalment is part
  // of that card bill; before that (and for future months) it's counted here.
  const instalments = instalmentsDueIn(ym, plans, cards, statements, marks);
  const instalmentsLeft = instalments.filter((i) => !i.bill && !i.mark).reduce((s, i) => s + i.amount, 0);
  const ticked = fixedDone + instalments.filter((i) => i.mark).reduce((s, i) => s + i.amount, 0);

  return (
    <div className="page-in space-y-6">
      {sp.open && <ScrollTo id={sp.open} />}
      <PageHeader title="Pay" action={<Link href="/pay/items" className="link text-sm">Manage</Link>}>
        <MonthNav label={monthLabel(ym)} prev={`/pay?month=${shiftMonth(ym, -1)}`} next={`/pay?month=${shiftMonth(ym, 1)}`} />
      </PageHeader>

      <section className="panel">
        <p className="text-[0.8125rem] font-semibold text-muted">Still to pay</p>
        <p className="mt-1.5 text-[2.375rem]">
          <Amount value={fixedLeft + billsLeft + instalmentsLeft} track="pay-left" />
        </p>
        <div className="mt-5">
          <MonthRunway
            start={start}
            end={addDays(end, -1)}
            href={`/pay?month=${ym}`}
            today={today}
            bills={statements}
            fixed={checklist.map((i) => ({ ...i, date: i.due_day ? dayIn(ym, i.due_day) : null }))}
            cards={cards} instalments={instalments} />
        </div>
        <dl className="num mt-4 grid grid-cols-2 gap-2">
          <PayStat label="Card bills" value={lkr(billsLeft)} />
          <PayStat label="Instalments" value={lkr(instalmentsLeft)} />
          <PayStat label="Fixed" value={lkr(fixedLeft)} />
          <PayStat label="Paid" value={lkr(ticked)} tone="text-in" />
        </dl>
      </section>

      {instalments.length > 0 && (
        <section id="instalments">
          <div className="section-head"><h2>Instalments</h2></div>
          <ul className="ledger">
            {instalments.map((i) => (
              <InstalmentRow open={sp.open === i.plan.id} key={`${i.plan.id}-${i.statement_date}`} i={i} today={today} ym={ym} payFrom={payFrom} />
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="section-head"><h2>Card bills</h2></div>
        {bills.length === 0 && cards.length === 0 && <p className="card p-5 text-[0.9375rem] text-muted">No credit cards.</p>}
        {bills.length > 0 && (
          <ul className="ledger">
            {bills.map((s) => <BillRow key={s.id} open={sp.open === s.id} s={s} payFrom={payFrom} today={today} ym={ym} />)}
          </ul>
        )}
        {ym === now && cardsWithoutBill.length > 0 && (
          <p className="hint mt-2">
            No bill yet: {cardsWithoutBill.map((c) => c.name).join(", ")}
          </p>
        )}
      </section>

      <section>
        <div className="section-head">
          <h2>Fixed payments</h2>
        </div>
        {checklist.length === 0 ? (
          <p className="card p-5 text-[0.9375rem] text-muted">
            None yet. <Link href="/pay/items/new" className="link">Add one</Link>
          </p>
        ) : (
          <ul className="ledger">
            {checklist.map((i) => <ItemRow key={i.id} open={sp.open === i.id} item={i} ym={ym} today={today} now={now} payFrom={payFrom} byId={byId} />)}
          </ul>
        )}
      </section>
    </div>
  );
}

function PayStat({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-0 rounded-2xl bg-surface-2 px-3.5 py-3">
      <dt className="text-[0.75rem] font-medium text-muted">{label}</dt>
      <dd className={`text-[0.9375rem] font-semibold ${tone}`}>{value}</dd>
    </div>
  );
}

// `open`: arrived here from this payment's Pay button on Home.
function InstalmentRow({ i, open, today, ym, payFrom }: { i: InstalmentDue; open: boolean; today: string; ym: string; payFrom: Account[] }) {
  const paid = instalmentPaid(i);
  const late = !paid && i.due_date !== null && i.due_date < today;
  const back = `/pay?month=${ym}`;
  const info = (
    <span className="min-w-0">
      <span className={`block truncate text-[0.9375rem] font-medium ${paid ? "text-muted line-through" : ""}`}>{i.plan.name}</span>
      <span className={`block text-[0.8125rem] ${late ? "text-out" : "text-muted"}`}>
        {i.no}/{i.plan.months} · {late ? `Overdue ${shortDate(i.due_date!)}` : i.due_date ? `Due ${shortDate(i.due_date)}` : i.card.name}
      </span>
    </span>
  );

  // Ticked: tap the filled D to undo.
  if (i.mark) {
    return (
      <li id={i.plan.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
        {info}
        <span className="-mr-2 flex shrink-0 items-center gap-1">
          <span className="num text-[0.9375rem] text-muted">{lkr(i.amount)}</span>
          <form action={unmarkInstalment}>
            <input type="hidden" name="mark_id" value={i.mark.id} />
            <input type="hidden" name="back" value={back} />
            <TaskCheck done label={`Undo ${i.plan.name}`} title="Tap to undo" />
          </form>
        </span>
      </li>
    );
  }

  // Paid through the full card bill: nothing to tick.
  if (paid) {
    return (
      <li id={i.plan.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
        {info}
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className="num text-[0.9375rem] text-muted">{lkr(i.amount)}</span>
          <span className="text-xs text-in">Paid</span>
        </span>
      </li>
    );
  }

  return (
    <li id={i.plan.id} className="px-4 py-2.5">
      <details open={open}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
          {info}
          <span className="-mr-2 flex shrink-0 items-center gap-1">
            <span className="num text-[0.9375rem] font-semibold">{lkr(i.amount)}</span>
            <span className="grid h-11 w-11 place-items-center"><TaskBubble /></span>
          </span>
        </summary>
        <form action={markInstalment} className="mt-3 grid gap-2">
          <input type="hidden" name="plan_id" value={i.plan.id} />
          <input type="hidden" name="month" value={i.statement_date.slice(0, 7)} />
          <input type="hidden" name="no" value={i.no} />
          <input type="hidden" name="back" value={back} />
          <Select
            name="account_id"
            label="Paid from"
            options={[
              ...accountOptions(payFrom, { balance: true, group: "Paid into the card from" }),
              { value: "none", label: "Just tick (paid with the card bill)", icon: ICONS.check, cls: "bg-fill", group: "Or" },
            ]}
            defaultValue={payFrom[0]?.id ?? "none"}
            required
          />
          <div className="grid grid-cols-2 gap-2">
            <AmountInput name="amount" defaultValue={i.amount.toFixed(2)} aria-label="Amount" />
            <input name="date" type="date" defaultValue={today} className="field" aria-label="Date" />
          </div>
          <CommitButton title="Mark paid" successTitle="Paid" className="w-full" />
        </form>
      </details>
    </li>
  );
}

function BillRow({ s, open, payFrom, today, ym }: { s: StatementView; open: boolean; payFrom: Account[]; today: string; ym: string }) {
  const due = s.remaining > 0;
  const info = (
    <>
      <span className="min-w-0">
        <span className={`block truncate text-[0.9375rem] font-medium ${due ? "" : "text-muted"}`}>{s.card_name}</span>
        <span className={`num block text-[0.8125rem] ${s.status === "overdue" ? "text-out" : "text-muted"}`}>
          {s.status === "overdue" ? "Overdue" : "Due"} {shortDate(s.due_date)}
        </span>
        {s.late && due && <span className="block text-[0.8125rem] text-out">Part overdue</span>}
      </span>
      <span className={`flex shrink-0 ${due ? "items-center gap-3" : "flex-col items-end gap-1"}`}>
        <span className={`num text-[0.9375rem] font-semibold ${due ? "" : "text-muted"}`}>{lkr(due ? s.remaining : s.carried?.amount ?? s.statement_balance)}</span>
        {!due ? <StatusChip status={s.status} days={s.days_left} /> : payFrom.length > 0 && <span className="btn btn-tonal btn-sm">Pay</span>}
      </span>
    </>
  );
  if (!due || !payFrom.length) {
    return <li id={s.id} className="flex items-center justify-between gap-3 px-4 py-2.5">{info}</li>;
  }
  return (
    <li id={s.id} className="py-2.5 pr-3 pl-4">
      <details open={open}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3">{info}</summary>
        <form action={payStatement} className="mt-3 grid gap-2 pr-1">
          <input type="hidden" name="card_id" value={s.account_id} />
          <input type="hidden" name="note" value={`${s.card_name} bill`} />
          <input type="hidden" name="back" value={`/pay?month=${ym}`} />
          <Select name="from_account_id" label="Pay from" options={accountOptions(payFrom, { balance: true })} defaultValue={payFrom[0].id} />
          <div className="grid grid-cols-2 gap-2">
            <AmountInput name="amount" defaultValue={s.remaining.toFixed(2)} aria-label="Amount" />
            <input name="date" type="date" defaultValue={today} className="field" aria-label="Date" />
          </div>
          <CommitButton title="Record payment" successTitle="Recorded" className="w-full" />
        </form>
      </details>
    </li>
  );
}

function ItemRow({
  item,
  open,
  ym,
  today,
  now,
  payFrom,
  byId,
}: {
  item: ChecklistItem;
  open: boolean;
  ym: string;
  today: string;
  now: string;
  payFrom: Account[];
  byId: Map<string, Account>;
}) {
  const from = item.pay_from_account_id ? byId.get(item.pay_from_account_id) : undefined;
  const date = ym === now ? today : dayIn(ym, item.due_day ?? 1);
  const late = !item.mark && item.due_day && ym === now && dayIn(ym, item.due_day) < today;
  const info = (
    <span className="min-w-0">
      <span className={`block truncate text-[0.9375rem] font-medium ${item.mark ? "text-muted line-through" : ""}`}>{item.name}</span>
      <span className={`block truncate text-[0.8125rem] ${late ? "text-out" : "text-muted"}`}>
        {[item.due_day && ordinal(item.due_day), from?.name].filter(Boolean).join(" · ") || "Any day"}
      </span>
    </span>
  );

  if (item.mark) {
    return (
      <li id={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
        {info}
        <span className="-mr-2 flex shrink-0 items-center gap-1">
          <span className="num text-[0.9375rem] text-muted">{lkr(item.amount)}</span>
          <form action={untickRecurring}>
            <input type="hidden" name="mark_id" value={item.mark.id} />
            <input type="hidden" name="month" value={ym} />
            <TaskCheck done label={`Undo ${item.name}`} title="Tap to undo" />
          </form>
        </span>
      </li>
    );
  }

  const hidden = (
    <>
      <input type="hidden" name="item_id" value={item.id} />
      <input type="hidden" name="month" value={ym} />
    </>
  );

  // One tap when the item has a default account; otherwise pick one first.
  if (from) {
    return (
      <li id={item.id} className={`flex items-center justify-between gap-3 px-4 py-2.5 ${open ? "bg-fill" : ""}`}>
        {info}
        <span className="-mr-2 flex shrink-0 items-center gap-1">
          <span className="num text-[0.9375rem] font-semibold">{lkr(item.amount)}</span>
          <form action={tickRecurring}>
            {hidden}
            <input type="hidden" name="account_id" value={from.id} />
            <input type="hidden" name="amount" value={item.amount} />
            <input type="hidden" name="date" value={date} />
            <TaskCheck done={false} label={`Mark ${item.name} paid`} />
          </form>
        </span>
      </li>
    );
  }

  return (
    <li id={item.id} className="px-4 py-2.5">
      <details open={open}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
          {info}
          <span className="-mr-2 flex shrink-0 items-center gap-1">
            <span className="num text-[0.9375rem] font-semibold">{lkr(item.amount)}</span>
            <span className="grid h-11 w-11 place-items-center"><TaskBubble /></span>
          </span>
        </summary>
        <form action={tickRecurring} className="mt-3 grid gap-2">
          {hidden}
          <Select
            name="account_id"
            label="Paid with"
            placeholder="Choose how you paid"
            options={[
              ...accountOptions(payFrom, { balance: true }),
              ...accountOptions([...byId.values()].filter((a) => a.type === "credit_card")),
              { value: "none", label: "Just tick (don't record)", icon: ICONS.check, cls: "bg-fill" },
            ]}
            required
          />
          <div className="grid grid-cols-2 gap-2">
            <AmountInput name="amount" defaultValue={item.amount.toFixed(2)} aria-label="Amount" />
            <input name="date" type="date" defaultValue={date} className="field" aria-label="Date" />
          </div>
          <CommitButton title="Mark paid" successTitle="Paid" className="w-full" />
        </form>
      </details>
    </li>
  );
}

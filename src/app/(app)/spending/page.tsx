import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { budgetState, loadCategories, loadSpending, type SpendRow } from "@/lib/categories";
import { colorOf, iconPath } from "@/lib/categoryLook";
import { currentMonth, lkr, monthLabel, shiftMonth } from "@/lib/format";
import Amount from "@/components/Amount";
import MonthNav from "@/components/MonthNav";
import NeedsMigration from "@/components/NeedsMigration";
import PageHeader from "@/components/PageHeader";
import { Icon } from "@/components/Icons";

export const dynamic = "force-dynamic";

export default async function SpendingPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const sp = await searchParams;
  const ym = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month ?? "") ? sp.month! : currentMonth();
  const supabase = await createClient();
  const categories = await loadCategories(supabase);
  const back = { href: "/", label: "Home" };
  if (!categories) {
    return (
      <div className="page-in space-y-6">
        <PageHeader title="Spending" back={back} />
        <NeedsMigration />
      </div>
    );
  }

  const { rows, total, before } = await loadSpending(supabase, ym, categories);
  const last = monthLabel(shiftMonth(ym, -1)).split(" ")[0];
  const spentRows = rows.filter((r) => r.spent > 0);
  const link = (m: string) => `/spending?month=${m}`;

  return (
    <div className="page-in space-y-6">
      <PageHeader title="Spending" back={back} action={<Link href="/categories" className="link px-2 text-[0.9375rem]">Edit</Link>}>
        <p className="mt-2 text-[2.5rem]"><Amount value={total} /></p>
        <p className="num mt-1 text-[0.8125rem] text-muted">{lkr(before)} in {last}</p>
        <MonthNav label={monthLabel(ym)} prev={link(shiftMonth(ym, -1))} next={link(shiftMonth(ym, 1))} />
      </PageHeader>

      {total > 0 && (
        <div className="split-bar" role="img" aria-label={spentRows.map((r) => `${r.category?.name ?? "Uncategorised"} ${Math.round((r.spent / total) * 100)}%`).join(", ")}>
          {spentRows.map((r) => (
            <span key={r.category?.id ?? "none"} style={{ flexGrow: r.spent, background: colorOf(r.category?.color ?? "gray") }} />
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <p className="card p-5 text-[0.9375rem] text-muted">Nothing spent in {monthLabel(ym)} or {last}.</p>
      ) : (
        <ul className="ledger">
          {rows.map((r) => <Row key={r.category?.id ?? "none"} r={r} ym={ym} total={total} last={last} />)}
        </ul>
      )}
      <p className="hint">Purchases on instalments count each month&apos;s instalment, not the full price. Card and loan payments aren&apos;t spending.</p>
    </div>
  );
}

function Row({ r, ym, total, last }: { r: SpendRow; ym: string; total: number; last: string }) {
  const c = r.category;
  const budget = c?.budget ?? null;
  const state = budget ? budgetState(r.spent, budget) : null;
  const pct = budget ? Math.min(100, (r.spent / budget) * 100) : total ? (r.spent / total) * 100 : 0;
  const bar = state === "over" ? "var(--out)" : state === "close" ? "var(--orange)" : colorOf(c?.color ?? "gray");
  return (
    <li>
      <Link href={`/transactions?month=${ym}&category=${c?.id ?? "none"}`} className="flex items-center gap-3.5 px-4 py-3">
        <span className="avatar text-white" style={{ background: colorOf(c?.color ?? "gray") }} aria-hidden>
          <Icon d={iconPath(c?.icon ?? "tag")} size={19} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3 text-[0.9375rem]">
            <span className="truncate font-medium">{c?.name ?? "Uncategorised"}</span>
            <span className="num shrink-0 font-semibold">{lkr(r.spent)}</span>
          </span>
          <span className="meter mt-1.5 block"><span style={{ width: `${pct}%`, background: bar }} /></span>
          <span className="num mt-1.5 flex flex-wrap justify-between gap-x-3 text-[0.8125rem] text-muted">
            {budget ? (
              <span className={state === "over" ? "text-out" : state === "close" ? "text-warn" : ""}>
                {state === "over" ? `${lkr(r.spent - budget)} over budget` : `${lkr(budget - r.spent)} left of ${lkr(budget)}`}
              </span>
            ) : (
              <span>{Math.round(pct)}% of spending</span>
            )}
            <span>{last} {lkr(r.before)}</span>
          </span>
          {r.instalments > 0 && <span className="num block text-[0.8125rem] text-muted">Includes {lkr(r.instalments)} of instalments</span>}
        </span>
      </Link>
    </li>
  );
}

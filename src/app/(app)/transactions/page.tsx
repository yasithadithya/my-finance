import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getAccounts } from "@/lib/data";
import { loadCategories } from "@/lib/categories";
import { currentMonth, dayLabel, lkr, monthLabel, monthRange, shiftMonth } from "@/lib/format";
import type { Txn } from "@/lib/types";
import TxnRow from "@/components/TxnRow";
import ExportLink from "@/components/ExportLink";
import MonthNav from "@/components/MonthNav";
import PageHeader from "@/components/PageHeader";
import FilterRail from "@/components/FilterRail";

/** "Today", "Yesterday" or the weekday name ("Monday"). */
function weekday(date: string) {
  const l = dayLabel(date);
  if (l === "Today" || l === "Yesterday") return l;
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
}

const spentOn =(list: Txn[]) => list.filter((t) => t.kind === "expense").reduce((s, t) => s + Number(t.amount), 0);

export const dynamic = "force-dynamic";

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; account?: string; category?: string }>;
}) {
  const sp = await searchParams;
  const ym = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : currentMonth();
  const account = sp.account ?? "";
  const { start, end } = monthRange(ym);

  const supabase = await createClient();
  const categories = await loadCategories(supabase);
  // "none" = expenses without a category.
  const category = sp.category === "none" || categories?.some((c) => c.id === sp.category) ? sp.category! : "";
  let q = supabase
    .from("transactions")
    .select("*")
    .gte("date", start)
    .lt("date", end)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false });
  if (account) q = q.or(`from_account_id.eq.${account},to_account_id.eq.${account}`);

  if (category && categories) {
    q = q.eq("kind", "expense");
    q = category === "none" ? q.is("category_id", null) : q.eq("category_id", category);
  }

  const [{ data }, accounts] = await Promise.all([q, getAccounts({ includeArchived: true })]);
  const txns = (data ?? []) as Txn[];
  const byId = new Map(accounts.map((a) => [a.id, a]));

  const groups = new Map<string, Txn[]>();
  for (const t of txns) groups.set(t.date, [...(groups.get(t.date) ?? []), t]);

  const link = (m: string, acc = account, cat = category) =>
    `/transactions?month=${m}${acc ? `&account=${acc}` : ""}${cat ? `&category=${cat}` : ""}`;

  return (
    <div className="page-in space-y-6">
      <PageHeader title="History" action={<ExportLink ym={ym} />}>
        <MonthNav label={monthLabel(ym)} prev={link(shiftMonth(ym, -1))} next={link(shiftMonth(ym, 1))} />
      </PageHeader>

      <div className="flex flex-col gap-3">
        <FilterRail
          label="Filter by account"
          selected={account || "all"}
          options={[
            { key: "all", label: "All", href: link(ym, "") },
            ...accounts.filter((a) => !a.archived).map((a) => ({ key: a.id, label: a.name, href: link(ym, a.id) })),
          ]}
        />
        {categories && categories.length > 0 && (
          <FilterRail
            label="Filter by category"
            selected={category || "all"}
            options={[
              { key: "all", label: "Any category", href: link(ym, account, "") },
              ...categories.filter((c) => !c.hidden || c.id === category).map((c) => ({ key: c.id, label: c.name, href: link(ym, account, c.id) })),
              { key: "none", label: "Uncategorised", href: link(ym, account, "none") },
            ]}
          />
        )}
      </div>

      {txns.length === 0 ? (
        <p className="card p-5 text-[0.9375rem] text-muted">
          {account || category ? "Nothing matches these filters this month." : "No transactions this month."} <Link href="/add" className="link">Add one</Link>
        </p>
      ) : (
        [...groups.entries()].map(([date, list]) => (
          <section key={date}>
            <div className="section-head">
              <h2 className="flex items-baseline gap-1.5">
                <span className="num text-text">{Number(date.slice(8, 10))}</span>
                <span>{weekday(date)}</span>
              </h2>
              {spentOn(list) > 0 && <span className="aside quiet num">Spent {lkr(spentOn(list))}</span>}
            </div>
            <ul className="ledger">
              {list.map((t) => <TxnRow key={t.id} t={t} byId={byId} categories={categories} />)}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

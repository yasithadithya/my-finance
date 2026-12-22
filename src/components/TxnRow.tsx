import Link from "next/link";
import { lkr, shortDate } from "@/lib/format";
import { Icon } from "@/components/Icons";
import { colorOf, iconPath } from "@/lib/categoryLook";
import type { Account, Category, Txn } from "@/lib/types";

// Arrow glyphs: money in (down-left), out (up-right), moved between accounts, adjusted.
const GLYPH = {
  income: { d: "M17 7 7 17M7 9v8h8", cls: "bg-in/14 text-in" },
  expense: { d: "M7 17 17 7M9 7h8v8", cls: "bg-out/14 text-out" },
  transfer: { d: "M4 9h14l-3-3M20 15H6l3 3", cls: "bg-fill text-muted" },
  adjustment: { d: "M5 12h14", cls: "bg-fill text-muted" },
} as const;

export default function TxnRow({ t, byId, categories, showDate = false }: { t: Txn; byId: Map<string, Account>; categories?: Category[] | null; showDate?: boolean }) {
  const cat = t.category_id ? categories?.find((c) => c.id === t.category_id) : undefined;
  const from = t.from_account_id ? byId.get(t.from_account_id)?.name ?? "—" : null;
  const to = t.to_account_id ? byId.get(t.to_account_id)?.name ?? "—" : null;
  const amount = Number(t.amount);

  let sub: string, value: string, tone: string;
  if (t.kind === "income") {
    sub = `Into ${to}`; value = "+" + lkr(amount); tone = "text-in";
  } else if (t.kind === "transfer") {
    sub = `${from} → ${to}`; value = lkr(amount); tone = "text-muted";
  } else if (t.kind === "adjustment") {
    sub = `Balance adjusted on ${from ?? to}`; value = (to ? "+" : "−") + lkr(amount); tone = "text-muted";
  } else {
    sub = cat ? `${cat.name} · ${from}` : from ?? ""; value = "−" + lkr(amount); tone = "";
  }
  const title = t.note || (t.kind === "transfer" ? "Transfer" : t.kind === "income" ? "Income" : t.kind === "adjustment" ? "Adjustment" : "Expense");
  if (showDate) sub = `${shortDate(t.date)} · ${sub}`;
  const g = GLYPH[t.kind as keyof typeof GLYPH] ?? GLYPH.expense;

  return (
    <li>
      <Link href={`/transactions/${t.id}`} className="flex items-center gap-3.5 px-4 py-3">
        {cat ? (
          <span className="avatar round text-white" style={{ background: colorOf(cat.color) }} aria-hidden>
            <Icon d={iconPath(cat.icon)} size={18} />
          </span>
        ) : (
        <span className={`avatar round ${g.cls}`} aria-hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
            <path d={g.d} />
          </svg>
        </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.9375rem] font-medium">{title}</span>
          <span className="block truncate text-[0.8125rem] text-muted">{sub}</span>
        </span>
        <span className={`num shrink-0 text-[0.9375rem] font-semibold ${tone}`}>{value}</span>
      </Link>
    </li>
  );
}

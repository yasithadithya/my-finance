import Amount from "@/components/Amount";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import AmountInput from "@/components/AmountInput";
import GlassSegments from "@/components/GlassSegments";
import CommitButton from "@/components/CommitButton";
import { createClient } from "@/lib/supabase/server";
import { loadAccounts, toPlan } from "@/lib/data";
import { unbilled, billedCount, leftToPay } from "@/lib/statements";
import { planPayoff, type Debt } from "@/lib/payoff";
import { currentMonth, lkr, monthLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function DebtsPage({ searchParams }: { searchParams: Promise<{ budget?: string; method?: string }> }) {
  const sp = await searchParams;
  const ym = currentMonth();
  const supabase = await createClient();
  const [accounts, plRes] = await Promise.all([loadAccounts(supabase), supabase.from("instalment_plans").select("*")]);

  const debtAccounts = accounts.filter((a) => (a.type === "credit_card" || a.type === "loan") && a.balance! < 0);
  const plans = (plRes.data ?? []).map(toPlan).filter((p) => unbilled(p, ym) > 0 && debtAccounts.some((a) => a.id === p.card_account_id));

  // A card's debt minus the instalments the bank holds = the part that can carry interest.
  const debts: Debt[] = debtAccounts.map((a) => {
    const held = plans.filter((p) => p.card_account_id === a.id).reduce((s, p) => s + unbilled(p, ym), 0);
    return { id: a.id, name: a.name, balance: Math.max(0, -a.balance! - held), rate: a.interest_rate ?? 0 };
  });
  const totalOwed = debtAccounts.reduce((s, a) => s - a.balance!, 0);
  const totalHeld = plans.reduce((s, p) => s + unbilled(p, ym), 0);

  const budget = Number((sp.budget ?? "").replace(/[,\s]/g, ""));
  const method = sp.method === "snowball" ? "snowball" : "avalanche";
  const plan = budget > 0 ? planPayoff(debts, plans, budget, method, ym) : null;

  return (
    <div className="page-in space-y-6">
      <PageHeader title="Debts" back={{ href: "/", label: "Home" }}>
        <p className="mt-2 text-[2.5rem] text-out"><Amount value={-totalOwed} track="debt-total" /></p>
        {totalHeld > 0 && <p className="num mt-1 text-[0.8125rem] text-muted">{lkr(totalHeld)} in instalments</p>}
      </PageHeader>

      {debtAccounts.length === 0 ? (
        <p className="card p-5 text-[0.9375rem]">No debts</p>
      ) : (
        <ul className="ledger">
          {debtAccounts.map((a) => (
              <li key={a.id}>
                <Link href={`/accounts/${a.id}`} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="min-w-0">
                    <span className="block truncate text-[0.9375rem] font-medium">{a.name}</span>
                    {a.interest_rate ? <span className="block text-[0.8125rem] text-muted">{a.interest_rate}%</span> : null}
                  </span>
                  <span className="num shrink-0 text-[0.9375rem] font-semibold text-out">{lkr(a.balance)}</span>
                </Link>
              </li>
            ))}
        </ul>
      )}

      {plans.length > 0 && (
        <section>
          <div className="section-head"><h2>Instalments</h2></div>
          <ul className="ledger text-sm">
            {plans.map((p) => (
              <li key={p.id} className="num flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block truncate text-[0.9375rem] font-medium">{p.name}</span>
                  <span className="block text-[0.8125rem] text-muted">{billedCount(p, ym)}/{p.months} · {lkr(p.monthly_amount)}</span>
                </span>
                <span className="shrink-0 text-[0.9375rem] font-semibold">{lkr(leftToPay(p, ym))}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {debtAccounts.length > 0 && (
        <section className="card p-4">
          <h2 className="mb-3 text-[1.0625rem] font-semibold">Payoff planner</h2>
          <form className="space-y-3">
            <div>
              <label className="label" htmlFor="budget">Monthly budget</label>
              <AmountInput id="budget" name="budget" defaultValue={sp.budget ?? ""} placeholder="e.g. 25000" required />
            </div>
            <GlassSegments
              label="Payoff order"
              name="method"
              defaultValue={method}
              options={[
                { value: "avalanche", label: "Highest interest" },
                { value: "snowball", label: "Smallest first" },
              ]}
            />
            <CommitButton title="Plan it" />
          </form>

          {plan && (
            <div className="mt-4 space-y-3 border-t border-line pt-4">
              {plan.ok ? (
                <p>
                  Debt-free in <strong>{plan.months} month{plan.months === 1 ? "" : "s"}</strong>, by{" "}
                  <strong>{monthLabel(plan.debtFree!)}</strong>.
                </p>
              ) : (
                <p className="text-out">Not enough to clear the debt. Try a bigger amount.</p>
              )}
              <p className="num text-sm text-muted">Interest {lkr(plan.totalInterest)}</p>
              <ul className="divide-y divide-line text-sm">
                {plan.cleared.map((c) => (
                  <li key={c.id} className="num flex justify-between py-2">
                    <span>{c.name}</span>
                    <span className="text-muted">{c.month ? `paid off ${monthLabel(c.month)}` : "not cleared"}</span>
                  </li>
                ))}
              </ul>
              {plan.firstMonth.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-medium text-muted">Next month</p>
                  <ul className="num space-y-1 text-sm">
                    {plan.firstMonth.map((f) => (
                      <li key={f.name} className="flex justify-between">
                        <span>{f.name}</span>
                        <span>{lkr(f.pay)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {debts.some((d) => !d.rate && d.balance > 0) && (
                <p className="text-xs text-muted">No rate set counts as 0%</p>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

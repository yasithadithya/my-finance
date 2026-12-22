import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadAccounts } from "@/lib/data";
import { loadGoals, viewGoal } from "@/lib/goals";
import { addDays, lkr, todayColombo } from "@/lib/format";
import { isDebtType } from "@/lib/types";
import { deleteGoal } from "@/app/actions";
import Amount from "@/components/Amount";
import GoalForm from "@/components/GoalForm";
import { GoalChip, goalDate, paceLine } from "@/components/GoalRow";
import HoldToConfirm from "@/components/HoldToConfirm";
import PageHeader from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function GoalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [accounts, goals] = await Promise.all([loadAccounts(supabase, { includeArchived: true }), loadGoals(supabase)]);
  const goal = goals?.find((g) => g.id === id);
  const account = goal && accounts.find((a) => a.id === goal.account_id);
  if (!goals || !goal || !account) notFound();
  const g = viewGoal(goal, account, todayColombo());
  const taken = new Set(goals.filter((x) => x.id !== id).map((x) => x.account_id));
  const free = accounts
    .filter((a) => a.id === account.id || (!a.archived && !isDebtType(a.type) && !taken.has(a.id)))
    .map(({ id, name }) => ({ id, name }));

  return (
    <div className="page-in space-y-6">
      <PageHeader title={goal.name} back={{ href: "/goals", label: "Savings goals" }}>
        <p className="mt-2 text-[2.5rem]"><Amount value={g.saved} track={`goal-${id}`} /></p>
        <p className="num mt-1 text-[0.9375rem] text-muted">
          of {lkr(goal.target_amount)} in <Link href={`/accounts/${account.id}`} className="link">{account.name}</Link>
        </p>
      </PageHeader>

      <section className="card p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="num text-[1.0625rem] font-semibold">{g.pct}%</span>
          <GoalChip status={g.status} />
        </div>
        <div className="meter mt-3"><span className="bg-accent" style={{ width: `${g.pct}%` }} /></div>
        <p className="num mt-3 text-[0.9375rem]">{paceLine(g)}</p>
        {g.status === "behind" && (
          <p className="num mt-1 text-[0.8125rem] text-muted">
            {lkr(g.behindBy)} below a steady pace from {lkr(goal.start_amount)} on {goalDate(goal.start_date)}.
          </p>
        )}
      </section>

      <section>
        <div className="section-head"><h2>Edit goal</h2></div>
        <GoalForm key={`${goal.account_id}-${goal.target_amount}`} initial={goal} accounts={free} tomorrow={addDays(todayColombo(), 1)} />
      </section>

      <form action={deleteGoal}>
        <input type="hidden" name="id" value={id} />
        <HoldToConfirm title="Hold to delete goal" committedTitle="Deleted" />
        <p className="hint mt-2 text-center">The account and its money stay as they are.</p>
      </form>
    </div>
  );
}

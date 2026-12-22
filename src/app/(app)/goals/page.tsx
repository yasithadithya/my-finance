import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { loadAccounts } from "@/lib/data";
import { loadGoals, viewGoals } from "@/lib/goals";
import { lkr, todayColombo } from "@/lib/format";
import GoalRow from "@/components/GoalRow";
import NeedsMigration from "@/components/NeedsMigration";
import PageHeader, { AddAction } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function GoalsPage() {
  const supabase = await createClient();
  const [accounts, goals] = await Promise.all([loadAccounts(supabase, { includeArchived: true }), loadGoals(supabase)]);
  const views = viewGoals(goals ?? [], accounts, todayColombo());
  const saved = views.reduce((s, g) => s + g.saved, 0);
  const target = views.reduce((s, g) => s + g.goal.target_amount, 0);

  return (
    <div className="page-in space-y-6">
      <PageHeader title="Goals" back={{ href: "/accounts", label: "Accounts" }} action={goals && <AddAction href="/goals/new" label="New goal" />}>
        {views.length > 1 && <p className="num mt-1.5 text-[0.9375rem] text-muted">{lkr(saved)} of {lkr(target)}</p>}
      </PageHeader>
      {!goals ? (
        <NeedsMigration />
      ) : views.length === 0 ? (
        <p className="card p-5 text-[0.9375rem] text-muted">
          None yet. <Link href="/goals/new" className="link">Add one</Link>
        </p>
      ) : (
        <ul className="ledger">{views.map((g) => <GoalRow key={g.goal.id} g={g} />)}</ul>
      )}
    </div>
  );
}

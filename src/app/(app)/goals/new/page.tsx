import { createClient } from "@/lib/supabase/server";
import { loadAccounts } from "@/lib/data";
import { loadGoals } from "@/lib/goals";
import { addDays, todayColombo } from "@/lib/format";
import { isDebtType } from "@/lib/types";
import GoalForm from "@/components/GoalForm";
import NeedsMigration from "@/components/NeedsMigration";
import PageHeader from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function NewGoalPage() {
  const supabase = await createClient();
  const [accounts, goals] = await Promise.all([loadAccounts(supabase), loadGoals(supabase)]);
  const taken = new Set(goals?.map((g) => g.account_id));
  const free = accounts.filter((a) => !isDebtType(a.type) && !taken.has(a.id)).map(({ id, name, type }) => ({ id, name, type }));
  return (
    <div className="page-in space-y-5">
      <PageHeader title="New goal" back={{ href: "/goals", label: "Goals" }} />
      {goals ? <GoalForm accounts={free} tomorrow={addDays(todayColombo(), 1)} /> : <NeedsMigration />}
    </div>
  );
}

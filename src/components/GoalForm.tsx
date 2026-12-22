"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveGoal } from "@/app/actions";
import AmountInput from "@/components/AmountInput";
import CommitButton from "@/components/CommitButton";
import type { Account, Goal } from "@/lib/types";

export default function GoalForm({
  initial,
  accounts,
  tomorrow,
}: {
  initial?: Goal;
  accounts: Pick<Account, "id" | "name">[];
  /** Earliest date on offer. */
  tomorrow: string;
}) {
  const [state, action] = useActionState(saveGoal, undefined);
  const typed = state?.values;
  const oldDate = initial?.target_date;
  return (
    <form action={action} className="space-y-4">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div>
        <label className="label" htmlFor="name">What are you saving for?</label>
        <input id="name" name="name" defaultValue={typed?.name ?? initial?.name} placeholder="e.g. Trip to Japan" className="field" autoComplete="off" required />
      </div>
      <div>
        <label className="label" htmlFor="target_amount">Target</label>
        <AmountInput id="target_amount" name="target_amount" defaultValue={initial?.target_amount ?? ""} required />
      </div>
      <div>
        <label className="label" htmlFor="account_id">Saved in</label>
        <select key={typed?.account_id} id="account_id" name="account_id" className="field" defaultValue={typed?.account_id ?? initial?.account_id ?? ""} required>
          <option value="" disabled>Choose account</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <p className="hint mt-1.5">
          The account&apos;s whole balance counts, so use one that holds only this. <Link href="/accounts/new" className="link">New account</Link>
        </p>
      </div>
      <div>
        <label className="label" htmlFor="target_date">Target date (optional)</label>
        <input id="target_date" name="target_date" type="date" min={oldDate && oldDate < tomorrow ? oldDate : tomorrow} defaultValue={typed?.target_date ?? oldDate ?? ""} className="field" />
        <p className="hint mt-1.5">With a date, the goal shows how much to save each month and whether you&apos;re on track.</p>
      </div>
      <CommitButton title={initial ? "Save" : "Add goal"} successTitle="Saved" error={state?.error} />
    </form>
  );
}

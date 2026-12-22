"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveGoal } from "@/app/actions";
import Select from "@/components/Select";
import { accountOptions } from "@/lib/accountLook";
import AmountInput from "@/components/AmountInput";
import CommitButton from "@/components/CommitButton";
import type { Account, Goal } from "@/lib/types";

export default function GoalForm({
  initial,
  accounts,
  tomorrow,
}: {
  initial?: Goal;
  accounts: Pick<Account, "id" | "name" | "type">[];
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
        <label className="label" htmlFor="name">Name</label>
        <input id="name" name="name" defaultValue={typed?.name ?? initial?.name} placeholder="e.g. Trip to Japan" className="field" autoComplete="off" required />
      </div>
      <div>
        <label className="label" htmlFor="target_amount">Target</label>
        <AmountInput id="target_amount" name="target_amount" defaultValue={initial?.target_amount ?? ""} required />
      </div>
      <div>
        <label className="label" htmlFor="account_id">Account</label>
        <Select
          key={typed?.account_id}
          id="account_id"
          name="account_id"
          options={accountOptions(accounts)}
          defaultValue={typed?.account_id ?? initial?.account_id ?? ""}
          placeholder="Choose account"
          required
        />
        {accounts.length === 0 && <Link href="/accounts/new" className="link mt-2 inline-block text-[0.9375rem]">Add an account</Link>}
      </div>
      <div>
        <label className="label" htmlFor="target_date">Target date</label>
        <input id="target_date" name="target_date" type="date" min={oldDate && oldDate < tomorrow ? oldDate : tomorrow} defaultValue={typed?.target_date ?? oldDate ?? ""} className="field" />
      </div>
      <CommitButton title={initial ? "Save" : "Add goal"} successTitle="Saved" error={state?.error} />
    </form>
  );
}

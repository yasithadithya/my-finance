"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createTxn, updateTxn } from "@/app/actions";
import AmountInput from "@/components/AmountInput";
import GlassSegments from "@/components/GlassSegments";
import CommitButton from "@/components/CommitButton";
import Select from "@/components/Select";
import CategoryPicker from "@/components/CategoryPicker";
import { accountOptions } from "@/lib/accountLook";
import type { Account, Category, Txn, TxnKind } from "@/lib/types";

type Kind = Exclude<TxnKind, "adjustment">;
const KINDS: { value: Kind; label: string }[] = [
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
  { value: "transfer", label: "Transfer" },
];

const LAST_KEY = "me:last-accounts";
function readLast(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(LAST_KEY) || "{}");
  } catch {
    return {};
  }
}
function writeLast(v: Record<string, string>) {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify(v));
  } catch {}
}

export default function TxnForm({
  accounts,
  today,
  initial,
  categories,
}: {
  accounts: Pick<Account, "id" | "name" | "type">[];
  today: string;
  initial?: Txn;
  /** Null until migration 0005 is run: the picker stays out of the form. */
  categories: Category[] | null;
}) {
  const editing = !!initial;
  const [state, action] = useActionState(editing ? updateTxn : createTxn, undefined);
  const [kind, setKind] = useState<Kind>((initial?.kind as Kind) ?? "expense");
  const [from, setFrom] = useState(initial?.from_account_id ?? "");
  const [to, setTo] = useState(initial?.to_account_id ?? "");
  const amountRef = useRef<HTMLInputElement>(null);

  // Pre-select the last accounts used (new transactions only).
  useEffect(() => {
    if (editing) return;
    const last = readLast();
    if (last.from && accounts.some((a) => a.id === last.from)) setFrom(last.from);
    if (last.to && accounts.some((a) => a.id === last.to)) setTo(last.to);
    amountRef.current?.focus();
  }, [editing, accounts]);

  const remember = () => writeLast({ from, to });

  const options = accountOptions(accounts);

  return (
    <form action={action} onSubmit={remember} className="space-y-4">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="kind" value={kind} />

      <GlassSegments label="Type" options={KINDS} value={kind} onChange={setKind} />

      <AmountInput
        ref={amountRef}
        size="hero"
        label="Amount"
        id="amount"
        name="amount"
        defaultValue={initial ? Number(initial.amount).toFixed(2) : ""}
        tone={kind === "income" ? "in" : undefined}
        className="py-3"
        required
      />

      {kind !== "income" && (
        <div>
          <label className="label" htmlFor="from">{kind === "transfer" ? "From" : "Paid with"}</label>
          <Select id="from" name="from_account_id" options={options} value={from} onChange={setFrom} placeholder="Choose account" required />
        </div>
      )}

      {kind !== "expense" && (
        <div>
          <label className="label" htmlFor="to">{kind === "transfer" ? "To" : "Into"}</label>
          <Select id="to" name="to_account_id" options={options} value={to} onChange={setTo} placeholder="Choose account" required />
        </div>
      )}

      {categories && kind === "expense" && <CategoryPicker categories={categories} initial={initial?.category_id} />}
      {/* Changing an expense to something else drops its category. */}
      {categories && kind !== "expense" && <input type="hidden" name="category_id" value="" />}

      <div>
        <label className="label" htmlFor="note">Note</label>
        <input id="note" name="note" defaultValue={initial?.note ?? ""} placeholder="e.g. dinner" className="field" autoComplete="off" />
      </div>

      <div>
        <label className="label" htmlFor="date">Date</label>
        <input id="date" name="date" type="date" defaultValue={initial?.date ?? today} className="field" required />
      </div>

      <div className={editing ? "pt-2" : "grid grid-cols-2 gap-2 pt-2"}>
        <CommitButton title={editing ? "Save changes" : "Save"} successTitle="Saved" error={state?.error} name="again" value="0" />
        {!editing && <CommitButton title="Save & next" successTitle="Saved" variant="plain" name="again" value="1" />}
      </div>
    </form>
  );
}

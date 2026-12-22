"use client";

import { useActionState, useState } from "react";
import { createAccount, updateAccount } from "@/app/actions";
import CommitButton from "@/components/CommitButton";
import Select from "@/components/Select";
import AmountInput from "@/components/AmountInput";
import { TYPE_LOOK } from "@/lib/accountLook";
import { ACCOUNT_TYPES, type Account, type AccountType } from "@/lib/types";

export default function AccountForm({ initial, today }: { initial?: Account; today: string }) {
  const editing = !!initial;
  const [state, action] = useActionState(editing ? updateAccount : createAccount, undefined);
  const [type, setType] = useState<AccountType>(initial?.type ?? "bank");
  const isCard = type === "credit_card";
  const hasInterest = ["fd", "credit_card", "loan", "savings"].includes(type);

  return (
    <form action={action} className="space-y-4">
      {initial && <input type="hidden" name="id" value={initial.id} />}

      <div>
        <label className="label" htmlFor="name">Name</label>
        <input id="name" name="name" defaultValue={initial?.name} placeholder="e.g. Com Bank" className="field" required />
      </div>

      <div>
        <label className="label" htmlFor="type">Type</label>
        <Select
          id="type"
          name="type"
          options={ACCOUNT_TYPES.map((t) => ({ ...t, ...TYPE_LOOK[t.value] }))}
          value={type}
          onChange={(v) => setType(v as AccountType)}
        />
      </div>
      <div>
        <label className="label" htmlFor="institution">Bank</label>
        <input id="institution" name="institution" defaultValue={initial?.institution ?? ""} placeholder=" " className="field" />
      </div>

      {isCard && (
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="label" htmlFor="credit_limit">Limit</label>
            <AmountInput id="credit_limit" name="credit_limit" defaultValue={initial?.credit_limit ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="billing_day">Statement day</label>
            <input id="billing_day" name="billing_day" inputMode="numeric" defaultValue={initial?.billing_day ?? 15} className="field num" />
          </div>
          <div>
            <label className="label" htmlFor="due_day">Due day</label>
            <input id="due_day" name="due_day" inputMode="numeric" defaultValue={initial?.due_day ?? 5} className="field num" />
          </div>
        </div>
      )}

      {isCard && !editing && (
        <div>
          <label className="label" htmlFor="available_credit">Available credit</label>
          <AmountInput id="available_credit" name="available_credit" />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="opening_balance">Opening balance</label>
          <AmountInput
            allowNegative
            id="opening_balance"
            name="opening_balance"
            defaultValue={initial ? initial.opening_balance : ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="opening_date">As of</label>
          <input id="opening_date" name="opening_date" type="date" defaultValue={initial?.opening_date ?? today} className="field" />
        </div>
      </div>
      {(isCard || type === "loan") && (
        <p className="hint -mt-2">{isCard && !editing ? "Fill in one. A balance you owe is negative." : "Negative if you owe."}</p>
      )}

      <div className="grid grid-cols-2 gap-3">
        {hasInterest && (
          <div>
            <label className="label" htmlFor="interest_rate">Interest %</label>
            <input id="interest_rate" name="interest_rate" inputMode="decimal" defaultValue={initial?.interest_rate ?? ""} className="field num" />
          </div>
        )}
        {type === "fd" && (
          <div>
            <label className="label" htmlFor="maturity_date">Matures</label>
            <input id="maturity_date" name="maturity_date" type="date" defaultValue={initial?.maturity_date ?? ""} className="field" />
          </div>
        )}
        <div className={hasInterest && type !== "fd" ? "" : "col-span-2"}>
          <label className="label" htmlFor="sort_order">Order</label>
          <input id="sort_order" name="sort_order" inputMode="numeric" defaultValue={initial?.sort_order ?? 0} className="field num" />
        </div>
      </div>
      {editing && (
        <label className="switch-row">
          <span className="text-[0.9375rem] font-medium">Archived</span>
          <input type="checkbox" name="archived" defaultChecked={initial?.archived} className="switch" />
        </label>
      )}

      <CommitButton title={editing ? "Save" : "Add account"} successTitle="Saved" error={state?.error} />
    </form>
  );
}

"use client";

import { useActionState, useState } from "react";
import { saveCategory } from "@/app/actions";
import AmountInput from "@/components/AmountInput";
import CommitButton from "@/components/CommitButton";
import { Icon } from "@/components/Icons";
import { CATEGORY_COLORS, CATEGORY_ICONS, colorOf } from "@/lib/categoryLook";
import type { Category } from "@/lib/types";

export default function CategoryForm({ initial, nextOrder = 0 }: { initial?: Category; nextOrder?: number }) {
  const [state, action] = useActionState(saveCategory, undefined);
  const typed = state?.values;
  const [color, setColor] = useState(initial?.color ?? "blue");
  const [icon, setIcon] = useState(initial?.icon ?? "tag");

  return (
    <form action={action} className="space-y-5" style={{ "--cat": colorOf(color) } as React.CSSProperties}>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div>
        <label className="label" htmlFor="name">Name</label>
        <input id="name" name="name" defaultValue={typed?.name ?? initial?.name} placeholder="e.g. Coffee" className="field" autoComplete="off" required />
      </div>

      <fieldset>
        <legend className="label">Icon</legend>
        <input type="hidden" name="icon" value={icon} />
        <div className="look-grid">
          {Object.entries(CATEGORY_ICONS).map(([key, d]) => (
            <button key={key} type="button" className="look-icon" aria-label={key} aria-pressed={icon === key} onClick={() => setIcon(key)}>
              <Icon d={d} size={21} />
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="label">Colour</legend>
        <input type="hidden" name="color" value={color} />
        <div className="look-grid">
          {Object.entries(CATEGORY_COLORS).map(([key, hex]) => (
            <button
              key={key}
              type="button"
              className="look-color"
              style={{ "--cat": hex } as React.CSSProperties}
              aria-label={key}
              aria-pressed={color === key}
              onClick={() => setColor(key)}
            />
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-[2fr_1fr] items-end gap-3">
        <div>
          <label className="label" htmlFor="budget">Monthly budget (optional)</label>
          <AmountInput id="budget" name="budget" defaultValue={initial?.budget ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor="sort_order">Order</label>
          <input id="sort_order" name="sort_order" inputMode="numeric" defaultValue={typed?.sort_order ?? initial?.sort_order ?? nextOrder} className="field num" />
        </div>
      </div>
      <p className="hint">Home warns you from 80% of the budget. It starts again each month.</p>

      <label className="switch-row">
        <span>
          <span className="block text-[0.9375rem] font-medium">Offer when adding</span>
          <span className="block text-[0.8125rem] text-muted">Turn off to hide it. Past payments keep it.</span>
        </span>
        <input type="checkbox" name="shown" key={typed?.shown ?? "off"} defaultChecked={typed ? typed.shown === "on" : !initial?.hidden} className="switch" />
      </label>
      <CommitButton title={initial ? "Save" : "Add category"} successTitle="Saved" error={state?.error} />
    </form>
  );
}

"use client";

import { useState } from "react";
import { Icon } from "@/components/Icons";
import { colorOf, iconPath } from "@/lib/categoryLook";
import type { Category } from "@/lib/types";

/** Tap one chip to say what a payment was for; tap it again to clear. */
export default function CategoryPicker({ categories, initial }: { categories: Category[]; initial?: string | null }) {
  const [picked, setPicked] = useState(initial ?? "");
  // A hidden category stays on offer for a payment that already has it.
  const shown = categories.filter((c) => !c.hidden || c.id === initial);
  return (
    <fieldset>
      <legend className="label">Category</legend>
      <input type="hidden" name="category_id" value={picked} />
      <div className="cat-chips">
        {shown.map((c) => (
          <button
            key={c.id}
            type="button"
            className="cat-chip"
            aria-pressed={picked === c.id}
            style={{ "--cat": colorOf(c.color) } as React.CSSProperties}
            onClick={() => {
              try { navigator.vibrate?.(6); } catch {}
              setPicked(picked === c.id ? "" : c.id);
            }}
          >
            <Icon d={iconPath(c.icon)} size={17} />
            {c.name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** The same choice as a pop-up field, for longer forms. */
export function CategorySelect({ categories, initial, hint }: { categories: Category[]; initial?: string | null; hint?: string }) {
  return (
    <div>
      <label className="label" htmlFor="category_id">Category</label>
      <select id="category_id" name="category_id" className="field" defaultValue={initial ?? ""}>
        <option value="">Uncategorised</option>
        {categories.filter((c) => !c.hidden || c.id === initial).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {hint && <p className="hint mt-1.5">{hint}</p>}
    </div>
  );
}

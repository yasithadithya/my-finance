"use client";

import { useState } from "react";
import { Icon } from "@/components/Icons";
import Select from "@/components/Select";
import { colorOf, iconPath } from "@/lib/categoryLook";
import type { Category } from "@/lib/types";

/** Tap one icon to say what a payment was for; tap it again to clear. */
export default function CategoryPicker({ categories, initial }: { categories: Category[]; initial?: string | null }) {
  const [picked, setPicked] = useState(initial ?? "");
  // A hidden category stays on offer for a payment that already has it.
  const shown = categories.filter((c) => !c.hidden || c.id === initial);
  return (
    <fieldset>
      <legend className="sr-only">Category</legend>
      <input type="hidden" name="category_id" value={picked} />
      <div className="cat-grid">
        {shown.map((c) => (
          <button
            key={c.id}
            type="button"
            className="cat-pick"
            aria-pressed={picked === c.id}
            style={{ "--cat": colorOf(c.color) } as React.CSSProperties}
            onClick={() => {
              try { navigator.vibrate?.(6); } catch {}
              setPicked(picked === c.id ? "" : c.id);
            }}
          >
            <span className="cat-dot"><Icon d={iconPath(c.icon)} size={20} /></span>
            <span>{c.name}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** The same choice as a dropdown, for longer forms. */
export function CategorySelect({ categories, initial }: { categories: Category[]; initial?: string | null }) {
  return (
    <div>
      <label className="label" htmlFor="category_id">Category</label>
      <Select
        id="category_id"
        name="category_id"
        defaultValue={initial ?? ""}
        options={[
          { value: "", label: "Uncategorised", icon: iconPath("tag"), color: colorOf("gray") },
          ...categories.filter((c) => !c.hidden || c.id === initial).map((c) => ({ value: c.id, label: c.name, icon: iconPath(c.icon), color: colorOf(c.color) })),
        ]}
      />
    </div>
  );
}

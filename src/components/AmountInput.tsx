"use client";

import { useState } from "react";

/**
 * Format a typed amount with thousands separators: "1250000.5" -> "1,250,000.5".
 * Keeps one decimal point, at most 2 decimals, and an optional leading minus.
 */
export function formatAmount(raw: string, allowNegative = false): string {
  const neg = allowNegative && raw.trim().startsWith("-");
  let s = raw.replace(/[^\d.]/g, "");
  const dot = s.indexOf(".");
  let int = dot === -1 ? s : s.slice(0, dot);
  const dec = dot === -1 ? null : s.slice(dot + 1).replace(/\./g, "").slice(0, 2);
  int = int.replace(/^0+(?=\d)/, "");
  if (int === "" && dec !== null) int = "0";
  s = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (dec !== null ? "." + dec : "");
  return (neg ? "-" : "") + s;
}

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "defaultValue" | "onChange" | "type"> & {
  /** Controlled value (the formatted string). */
  value?: string;
  defaultValue?: string | number | null;
  /** Called with the formatted string. */
  onValueChange?: (formatted: string) => void;
  allowNegative?: boolean;
  ref?: React.Ref<HTMLInputElement>;
};

/**
 * Money field that shows "1,250,000.00" while you type. The commas are posted
 * with the form; the server and previews strip them before parsing.
 */
export default function AmountInput({ value, defaultValue, onValueChange, allowNegative, className, ...rest }: Props) {
  const [own, setOwn] = useState(() =>
    defaultValue === null || defaultValue === undefined || defaultValue === "" ? "" : formatAmount(String(defaultValue), allowNegative),
  );
  const shown = value !== undefined ? formatAmount(value, allowNegative) : own;

  function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const el = e.target;
    const caret = el.selectionStart ?? el.value.length;
    // How many digits/dots sit before the caret: the caret goes back after them.
    const before = el.value.slice(0, caret).replace(/[^\d.-]/g, "").length;
    const next = formatAmount(el.value, allowNegative);
    if (value === undefined) setOwn(next);
    onValueChange?.(next);
    requestAnimationFrame(() => {
      if (document.activeElement !== el) return;
      let pos = 0, seen = 0;
      while (pos < next.length && seen < before) {
        if (/[\d.-]/.test(next[pos])) seen++;
        pos++;
      }
      el.setSelectionRange(pos, pos);
    });
  }

  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      className={className}
      value={shown}
      onChange={onChange}
    />
  );
}

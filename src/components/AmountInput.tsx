"use client";
// Ported from SwiftPieces AmountField. Copyright (c) 2026 Saivion Hayes. MIT + Commons Clause:
// may be used as part of this app; the component itself may not be sold or redistributed.
import { useEffect, useLayoutEffect, useRef, useState } from "react";

const MAX_INT_DIGITS = 12;
const FRACTION_DIGITS = 2; // LKR
const group = new Intl.NumberFormat("en-LK", { maximumFractionDigits: 0 });

/** The typed amount as ASCII digits, kept apart from formatting so the display is rebuilt on every keystroke. */
type Buffer = { neg: boolean; int: string; frac: string | null };

const EMPTY: Buffer = { neg: false, int: "", frac: null };

/** Parses a value or pasted text such as "1,234.56", "Rs 99" or "1 234.5" into a buffer; null if it is not one amount. */
function parse(text: string, allowNegative: boolean): Buffer | null {
  const t = text.trim();
  if (t === "") return EMPTY;
  const neg = allowNegative && /^-|^\(.*\)$/.test(t.replace(/^(rs\.?|lkr)\s*/i, ""));
  const cleaned = t.replace(/^(rs\.?|lkr)\s*/i, "").replace(/[\s,()-]/g, "");
  if (!/^\d*\.?\d*$/.test(cleaned) || cleaned === "." ) return null;
  const [i, f] = cleaned.split(".");
  const int = i.replace(/^0+(?=\d)/, "");
  if (int.length > MAX_INT_DIGITS) return null;
  return { neg, int: int === "" && f !== undefined ? "0" : int, frac: f === undefined ? null : f.slice(0, FRACTION_DIGITS) };
}

/** Locale-free canonical form posted with the form, e.g. "-1234.5". */
const canonical = (b: Buffer) => (b.int === "" && b.frac === null ? "" : (b.neg ? "-" : "") + (b.int || "0") + (b.frac !== null ? "." + b.frac : ""));
/** Formats exactly what was typed: "12." keeps its separator and "12.50" keeps its zero. */
const display = (b: Buffer) => (b.int === "" && b.frac === null ? "0" : (b.neg ? "−" : "") + group.format(Number(b.int || "0")) + (b.frac !== null ? "." + b.frac : ""));
/** Leaving the field settles "12.5" to "12.50" and "12." to "12". */
const settle = (b: Buffer): Buffer => (b.frac === null || b.frac === "" ? { ...b, frac: null } : { ...b, frac: b.frac.padEnd(FRACTION_DIGITS, "0") });

/** Formats a typed amount with thousands separators, as the field shows it ("1250000.5" -> "1,250,000.5"). */
export function formatAmount(raw: string, allowNegative = false): string {
  const b = parse(raw, allowNegative);
  return b ? display(b) : raw;
}

type Props = {
  id?: string;
  name?: string;
  /** Caption above the amount (uppercase); also the accessible name when no <label> points at the field. */
  label?: string;
  "aria-label"?: string;
  defaultValue?: string | number | null;
  /** Controlled value (canonical or formatted). */
  value?: string;
  onValueChange?: (canonical: string) => void;
  allowNegative?: boolean;
  /** "hero" is a large centred figure that shrinks to fit; "compact" is a 56pt liquid glass form-row block. */
  size?: "hero" | "compact";
  placeholder?: string;
  required?: boolean;
  autoFocus?: boolean;
  className?: string;
  tone?: "in";
  ref?: React.Ref<HTMLInputElement>;
};

/**
 * Currency amount entry that formats live as each digit lands, with a semibold figure, a blinking signal caret right
 * after the digits, robust paste, and a refused keystroke (past 12 digits or 2 decimals) that knocks the field once.
 * The field keeps its own digit buffer, so the caret never jumps and separators never break parsing; the form
 * posts the plain number ("1234.5").
 */
export default function AmountInput({
  id, name, label, defaultValue, value, onValueChange, allowNegative = false, size = "compact", required, autoFocus, className = "", tone, ref, ...rest
}: Props) {
  const [buffer, setBuffer] = useState<Buffer>(() => parse(value ?? (defaultValue == null ? "" : String(defaultValue)), allowNegative) ?? EMPTY);
  const [focused, setFocused] = useState(false);
  const [knocks, setKnocks] = useState(0);
  const input = useRef<HTMLInputElement | null>(null);
  const figure = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);

  // Rebuild from an external value; own writes compare equal and are skipped.
  useEffect(() => {
    if (value === undefined) return;
    const b = parse(value, allowNegative);
    if (b && canonical(b) !== canonical(buffer)) setBuffer(b);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // The hero figure shrinks to fit its width, on the digits' own spring.
  useLayoutEffect(() => {
    if (size !== "hero" || !figure.current || !box.current) return;
    const natural = figure.current.scrollWidth, available = box.current.clientWidth;
    setFit(natural > 0 && available > 0 ? Math.min(1, available / natural) : 1);
  }, [buffer, size]);

  function commit(next: Buffer) {
    setBuffer(next);
    onValueChange?.(canonical(next));
  }
  function refuse() {
    setKnocks((k) => k + 1);
    try { navigator.vibrate?.([12, 40, 12]); } catch {}
  }

  /** One character is a key, several are a paste, a shorter value is a backspace. */
  function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const typed = e.target.value;
    const before = canonical(buffer);
    if (typed.length < before.length) {
      commit(parse(typed, allowNegative) ?? EMPTY);
      return;
    }
    const added = typed.startsWith(before) ? typed.slice(before.length) : typed;
    if (added.length > 1 || !typed.startsWith(before)) {
      const pasted = parse(added, allowNegative);
      return pasted ? commit(pasted) : refuse();
    }
    const k = added;
    if (k === "-" && allowNegative) return commit({ ...buffer, neg: !buffer.neg });
    if (k === "." || k === ",") {
      if (buffer.frac !== null) return refuse();
      return commit({ ...buffer, int: buffer.int || "0", frac: "" });
    }
    if (!/\d/.test(k)) return refuse();
    if (buffer.frac !== null) {
      if (buffer.frac.length >= FRACTION_DIGITS) return refuse();
      return commit({ ...buffer, frac: buffer.frac + k });
    }
    if (buffer.int.length >= MAX_INT_DIGITS) return refuse();
    commit({ ...buffer, int: (buffer.int === "0" ? "" : buffer.int) + k });
  }

  const empty = buffer.int === "" && buffer.frac === null;
  const hero = size === "hero";

  return (
    <div className={`amount-field ${hero ? "is-hero" : "is-compact sp-glass"} ${focused ? "is-focused" : ""} ${className}`}>
      {label && hero && <span className="amount-caption" aria-hidden>{label}</span>}
      <div ref={box} className="amount-box" key={knocks} data-knock={knocks > 0 || undefined}>
        <span
          ref={figure}
          className="amount-figure num"
          style={hero ? { scale: String(fit) } : undefined}
          aria-hidden
        >
          <span className="amount-symbol">Rs</span>
          <span className={`amount-digits ${empty ? "is-empty" : ""} ${tone === "in" ? "text-in" : ""}`}>
            {display(buffer).split("").map((ch, i) => (
              // Keyed by place and character, so only a digit that changed rolls in.
              <span key={`${i}-${ch}`} className="amount-digit">{ch}</span>
            ))}
          </span>
          <span className="amount-caret" />
        </span>
        {/* The real input: invisible, over the figure, so a tap focuses it, long-press offers Paste and keys work. */}
        <input
          {...rest}
          ref={(el) => {
            input.current = el;
            if (typeof ref === "function") ref(el);
            else if (ref) (ref as React.RefObject<HTMLInputElement | null>).current = el;
          }}
          id={id}
          name={name}
          aria-label={rest["aria-label"] ?? (label || undefined)}
          inputMode="decimal"
          autoComplete="off"
          required={required}
          autoFocus={autoFocus}
          className="amount-input"
          value={canonical(buffer)}
          onChange={onChange}
          onFocus={(e) => { setFocused(true); const el = e.currentTarget; requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length)); }}
          onBlur={() => { setFocused(false); const s = settle(buffer); if (canonical(s) !== canonical(buffer)) commit(s); }}
          onSelect={(e) => { const el = e.currentTarget; if (el.selectionStart !== el.value.length) el.setSelectionRange(el.value.length, el.value.length); }}
        />
      </div>
    </div>
  );
}

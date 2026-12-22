"use client";

import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon, ICONS } from "@/components/Icons";

export interface SelectOption {
  value: string;
  label: string;
  /** Shown at the end of the row, such as a balance. */
  detail?: string;
  /** Icon path, with a class or a colour for its tile. */
  icon?: string;
  cls?: string;
  color?: string;
  /** Heading over this option and the ones after it with the same group. */
  group?: string;
}

const GAP = 6;
const EDGE = 12; // kept clear at the screen's edges
const MAX_HEIGHT = 340;

/**
 * The app's dropdown: a field that opens a list. It posts with its form under `name`, like a native select.
 * Focus stays on the field, so arrows, Home/End, typing a name, Enter and Escape all work from there.
 * Put it straight after its <label className="label" htmlFor={id}> and the label floats inside, as on other fields.
 */
export default function Select({
  options,
  name,
  id,
  value,
  defaultValue = "",
  onChange,
  placeholder = "Choose",
  required = false,
  label,
}: {
  options: SelectOption[];
  name: string;
  id?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  required?: boolean;
  /** Accessible name, where there's no <label>. */
  label?: string;
}) {
  const auto = useId();
  const uid = id ?? auto;
  const [own, setOwn] = useState(defaultValue);
  const current = value ?? own;
  const index = options.findIndex((o) => o.value === current);
  const picked = options[index];

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [missing, setMissing] = useState(false);
  const [place, setPlace] = useState<React.CSSProperties>({});
  const field = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });

  function show(at = index) {
    setActive(Math.max(0, at));
    setOpen(true);
    field.current?.focus(); // iOS doesn't focus a tapped button
  }

  function choose(i: number) {
    const o = options[i];
    setOpen(false);
    if (!o) return;
    setMissing(false);
    if (o.value === current) return;
    try { navigator.vibrate?.(6); } catch {}
    if (value === undefined) setOwn(o.value);
    onChange?.(o.value);
  }

  // Below the field if the list fits there or there's more room than above; follows the field as the page moves.
  useLayoutEffect(() => {
    if (!open) return;
    const put = () => {
      const r = field.current!.getBoundingClientRect();
      const wanted = Math.min(MAX_HEIGHT, list.current!.scrollHeight);
      const below = window.innerHeight - r.bottom - GAP - EDGE;
      const above = r.top - GAP - EDGE;
      const down = below >= wanted || below >= above;
      const width = Math.min(Math.max(r.width, 240), window.innerWidth - 2 * EDGE);
      setPlace({
        width,
        left: Math.max(EDGE, Math.min(r.left, window.innerWidth - EDGE - width)),
        maxHeight: Math.max(96, Math.min(MAX_HEIGHT, down ? below : above)),
        transformOrigin: down ? "top" : "bottom",
        ...(down ? { top: r.bottom + GAP } : { bottom: window.innerHeight - r.top + GAP }),
      });
    };
    put();
    const onScroll = (e: Event) => { if (e.target !== list.current) put(); };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", put);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", put);
    };
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(`${uid}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, uid]);

  /** The option whose name starts with what was just typed; the same letter again steps through its matches. */
  function match(key: string): number {
    const t = typed.current;
    const now = Date.now();
    t.text = now - t.at > 700 ? key : t.text + key;
    t.at = now;
    const same = [...t.text].every((c) => c === t.text[0]);
    const text = (same ? t.text[0] : t.text).toLowerCase();
    const from = (open ? active : index) + (same ? 1 : 0);
    for (let n = 0; n < options.length; n++) {
      const i = (Math.max(0, from) + n) % options.length;
      if (options[i].label.toLowerCase().startsWith(text)) return i;
    }
    return -1;
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.ctrlKey || e.metaKey) return;
    const last = options.length - 1;
    const typing = e.key.length === 1 && (e.key !== " " || (!!typed.current.text && Date.now() - typed.current.at < 700));
    if (typing) {
      e.preventDefault();
      const i = match(e.key);
      if (i >= 0) { if (open) setActive(i); else show(i); }
      return;
    }
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); show(); }
      return;
    }
    if (e.key === "Tab") return choose(active);
    const moves: Record<string, () => void> = {
      ArrowDown: () => (e.altKey ? choose(active) : setActive(Math.min(last, active + 1))),
      ArrowUp: () => (e.altKey ? choose(active) : setActive(Math.max(0, active - 1))),
      Home: () => setActive(0),
      End: () => setActive(last),
      Enter: () => choose(active),
      " ": () => choose(active),
      Escape: () => setOpen(false),
    };
    if (!moves[e.key]) return;
    e.preventDefault();
    e.stopPropagation();
    moves[e.key]();
  }

  return (
    <>
      <button
        ref={field}
        type="button"
        id={uid}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${uid}-list` : undefined}
        aria-activedescendant={open ? `${uid}-${active}` : undefined}
        aria-label={label}
        aria-required={required || undefined}
        aria-invalid={missing || undefined}
        aria-describedby={missing ? `${uid}-error` : undefined}
        className="field select"
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        onKeyUp={(e) => { if (e.key === " ") e.preventDefault(); }} // Firefox clicks on key up
        onBlur={() => setOpen(false)}
      >
        <span className="select-value">
          <span className={`truncate ${picked ? "" : "text-muted"}`}>{picked?.label ?? placeholder}</span>
          {picked?.detail && <span className="shrink-0 text-[0.9375rem] text-muted">{picked.detail}</span>}
        </span>
        <Icon d="m7 9 5-5 5 5M7 15l5 5 5-5" size={14} strokeWidth={2.5} className="shrink-0 text-muted" />
      </button>
      {/* What the form posts. Not type="hidden", which the browser would skip when it checks required fields. */}
      <input
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        autoComplete="off"
        name={name}
        value={current}
        required={required}
        onChange={() => {}}
        onInvalid={(e) => {
          e.preventDefault();
          setMissing(true);
          field.current?.scrollIntoView({ block: "center" });
          field.current?.focus();
        }}
      />
      {missing && <p id={`${uid}-error`} role="alert" className="hint mt-1.5 text-out!">{placeholder} to continue.</p>}

      {open && createPortal(
        <>
          {/* Takes the tap that closes the list, so it can't also press something underneath. */}
          <div className="select-backdrop" onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(false)} />
          <div
            ref={list}
            id={`${uid}-list`}
            role="listbox"
            aria-label={label ?? placeholder}
            className="select-list"
            style={place}
            onMouseDown={(e) => e.preventDefault()} // keeps focus on the field
          >
            {options.map((o, i) => (
              <Fragment key={o.value}>
                {o.group && o.group !== options[i - 1]?.group && <div className="select-group" aria-hidden>{o.group}</div>}
                <div
                  id={`${uid}-${i}`}
                  role="option"
                  aria-selected={i === index}
                  className={`select-option ${i === active ? "is-active" : ""}`}
                  onClick={() => choose(i)}
                  onPointerMove={(e) => { if (e.pointerType === "mouse" && i !== active) setActive(i); }}
                >
                  {o.icon && (
                    <span className={`select-icon ${o.cls ?? ""}`} style={o.color ? { background: o.color, color: "#fff" } : undefined} aria-hidden>
                      <Icon d={o.icon} size={16} />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">{o.label}</span>
                  {o.detail && <span className="shrink-0 text-[0.875rem] text-muted">{o.detail}</span>}
                  <Icon d={ICONS.check} size={18} strokeWidth={2.6} className={`shrink-0 text-accent ${i === index ? "" : "invisible"}`} />
                </div>
              </Fragment>
            ))}
          </div>
        </>,
        document.body,
      )}
    </>
  );
}

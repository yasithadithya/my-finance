"use client";
// Ported from SwiftPieces FilterRail. Copyright (c) 2026 Saivion Hayes. MIT + Commons Clause:
// may be used as part of this app; the component itself may not be sold or redistributed.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

export type RailOption = { key: string; label: string; href: string };

/**
 * A scrolling rail of liquid glass filter chips resting apart as their own bubbles. The pick is marked by a signal
 * glass puck that stretches between chips, its leading edge first, while every label turns to the selected ink
 * exactly under its edge. The chosen chip scrolls into view, and the edges fade only when the content overflows.
 */
export default function FilterRail({ options, selected, label }: { options: RailOption[]; selected: string; label: string }) {
  const router = useRouter();
  const [pick, setPick] = useState(selected);
  const [edges, setEdges] = useState<{ lo: number; hi: number; forward: boolean } | null>(null);
  const [fade, setFade] = useState({ start: false, end: false });
  const scroller = useRef<HTMLDivElement>(null);
  const chips = useRef<Map<string, HTMLAnchorElement>>(new Map());

  useEffect(() => setPick(selected), [selected]);

  // The puck's edges sit under the picked chip; moving them is what animates (see the CSS).
  useLayoutEffect(() => {
    const el = chips.current.get(pick);
    if (!el) return;
    const lo = el.offsetLeft, hi = el.offsetLeft + el.offsetWidth;
    setEdges((e) => ({ lo, hi, forward: !e || lo > e.lo }));
  }, [pick]);

  // The chosen chip scrolls into view, centred.
  useEffect(() => {
    const el = chips.current.get(pick), sc = scroller.current;
    if (!el || !sc) return;
    sc.scrollTo({ left: el.offsetLeft + el.offsetWidth / 2 - sc.clientWidth / 2, behavior: edges ? "smooth" : "auto" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pick]);

  function onScroll() {
    const sc = scroller.current;
    if (!sc) return;
    setFade({ start: sc.scrollLeft > 1, end: sc.scrollLeft + sc.clientWidth < sc.scrollWidth - 1 });
  }
  useEffect(onScroll, []);

  const faces = (ink: boolean) =>
    options.map((o) => (
      <span key={o.key} className="rail-face" aria-hidden={ink || undefined}>{o.label}</span>
    ));

  return (
    <div
      ref={scroller}
      className={`rail ${fade.start ? "fade-start" : ""} ${fade.end ? "fade-end" : ""}`}
      onScroll={onScroll}
      role="tablist"
      aria-label={label}
    >
      <div className="rail-content">
        {options.map((o) => (
          <Link
            key={o.key}
            ref={(el) => { if (el) chips.current.set(o.key, el); else chips.current.delete(o.key); }}
            href={o.href}
            role="tab"
            aria-selected={o.key === pick}
            scroll={false}
            className="rail-chip sp-glass"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey) return;
              e.preventDefault();
              if (o.key === pick) return;
              try { navigator.vibrate?.(6); } catch {}
              setPick(o.key);
              router.push(o.href, { scroll: false });
            }}
          >
            {o.label}
          </Link>
        ))}
        {edges && (
          <span
            className={`rail-puck sp-glass ${edges.forward ? "is-forward" : "is-back"}`}
            style={{ "--lo": `${edges.lo}px`, "--hi": `${edges.hi}px` } as React.CSSProperties}
            aria-hidden
          >
            <span className="rail-ink">{faces(true)}</span>
          </span>
        )}
      </div>
    </div>
  );
}

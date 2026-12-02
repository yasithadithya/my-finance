"use client";
// Ported from SwiftPieces GlassSegments. Copyright (c) 2026 Saivion Hayes. MIT + Commons Clause:
// may be used as part of this app; the component itself may not be sold or redistributed.
import { useEffect, useRef, useState } from "react";

type Option<T extends string> = { value: T; label: string };

const tick = () => {
  try { navigator.vibrate?.(6); } catch {}
};

/**
 * A liquid glass segmented control: a signal-tinted glass indicator on a glass track. It moves like liquid, the edge
 * facing the new segment leading on the tight spring and the far edge following on the responsive one, so it
 * stretches across and gathers in. Grab it to scrub: it lifts under the finger and lands where the flick was heading,
 * while the label ink flips exactly under its edge. Tapping a segment works too.
 *
 * Pass `name` to post the value with a form (a hidden input carries it).
 */
export default function GlassSegments<T extends string>({
  options,
  value,
  defaultValue,
  onChange,
  name,
  label,
  className = "",
}: {
  options: Option<T>[];
  value?: T;
  defaultValue?: T;
  onChange?: (v: T) => void;
  name?: string;
  /** Accessible name of the group. */
  label: string;
  className?: string;
}) {
  const n = options.length;
  const [own, setOwn] = useState<T>(defaultValue ?? options[0].value);
  const current = value ?? own;
  const index = Math.max(0, options.findIndex((o) => o.value === current));

  // The indicator's two edges, in segments. Each moves on its own spring (see the CSS), so they can lead and trail.
  const [edges, setEdges] = useState({ lo: index, hi: index + 1, forward: true });
  const [dragging, setDragging] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ x0: number; c0: number; grabbed: boolean; moved: boolean; t: number; x: number; v: number; last: number } | null>(null);

  useEffect(() => {
    if (dragging) return;
    setEdges((e) => (e.lo === index && e.hi === index + 1 ? e : { lo: index, hi: index + 1, forward: index > e.lo }));
  }, [index, dragging]);

  function select(i: number) {
    const v = options[i].value;
    if (v === current) {
      setEdges((e) => ({ lo: i, hi: i + 1, forward: i > e.lo })); // land back home after a scrub
      return;
    }
    tick();
    if (value === undefined) setOwn(v);
    onChange?.(v);
  }

  /** Pointer x in segments from the track's leading end. */
  function toSeg(clientX: number) {
    const r = track.current!.getBoundingClientRect();
    return ((clientX - r.left - 3) / (r.width - 6)) * n;
  }

  function onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0) return;
    const s = toSeg(e.clientX);
    gesture.current = { x0: e.clientX, c0: s, grabbed: s >= edges.lo && s <= edges.hi, moved: false, t: e.timeStamp, x: e.clientX, v: 0, last: Math.floor(s) };
    track.current?.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent) {
    const g = gesture.current;
    if (!g) return;
    const dt = Math.max(1, e.timeStamp - g.t);
    g.v = ((e.clientX - g.x) / dt) * 1000; // px/s
    g.t = e.timeStamp;
    g.x = e.clientX;
    if (!g.moved && Math.abs(e.clientX - g.x0) < 3) return;
    g.moved = true;
    if (!g.grabbed) return;
    if (!dragging) setDragging(true);
    // Directly under the finger, never through an animation, with rubber-band give past either end.
    let center = toSeg(e.clientX);
    const min = 0.5, max = n - 0.5, band = (o: number) => (1 - 1 / (Math.abs(o) * 0.55 / 0.15 + 1)) * 0.15 * Math.sign(o);
    if (center < min) center = min + band(center - min);
    if (center > max) center = max + band(center - max);
    setEdges({ lo: center - 0.5, hi: center + 0.5, forward: true });
    const seg = Math.min(n - 1, Math.max(0, Math.floor(center)));
    if (seg !== g.last) { g.last = seg; tick(); }
  }
  function onPointerUp(e: React.PointerEvent) {
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    if (g.grabbed && g.moved) {
      setDragging(false);
      // Land where the flick was heading, not just where the finger let go.
      const r = track.current!.getBoundingClientRect();
      const projected = toSeg(e.clientX) + ((g.v / 1000) * 0.99 / 0.01) / ((r.width - 6) / n) * 0.1;
      select(Math.min(n - 1, Math.max(0, Math.floor(projected))));
    } else if (!g.moved) {
      select(Math.min(n - 1, Math.max(0, Math.floor(toSeg(e.clientX)))));
    }
  }

  const style = { "--n": n, "--lo": edges.lo, "--hi": edges.hi } as React.CSSProperties;
  const labels = (ink: boolean) =>
    options.map((o, i) => (
      <span key={o.value} className="seg-label" aria-hidden={ink || undefined}>
        {!ink ? (
          <button
            type="button"
            role="radio"
            aria-checked={i === index}
            tabIndex={i === index ? 0 : -1}
            onClick={(e) => { if (e.detail === 0) select(i); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); select(Math.min(n - 1, index + 1)); }
              if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); select(Math.max(0, index - 1)); }
            }}
          >
            {o.label}
          </button>
        ) : (
          o.label
        )}
      </span>
    ));

  return (
    <div
      ref={track}
      role="radiogroup"
      aria-label={label}
      className={`glass-seg sp-glass sp-group ${dragging ? "is-dragging" : ""} ${edges.forward ? "is-forward" : "is-back"} ${className}`}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { gesture.current = null; setDragging(false); setEdges({ lo: index, hi: index + 1, forward: true }); }}
    >
      {name && <input type="hidden" name={name} value={current} />}
      <div className="seg-row">{labels(false)}</div>
      {/* The indicator, carrying the same row in the selected ink, so the colour hands over exactly under its edge. */}
      <div className="seg-indicator sp-glass" aria-hidden>
        <div className="seg-row seg-ink">{labels(true)}</div>
      </div>
    </div>
  );
}

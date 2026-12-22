"use client";
// Ported from SwiftPieces Odometer. Copyright (c) 2026 Saivion Hayes. MIT + Commons Clause:
// may be used as part of this app; the component itself may not be sold or redistributed.
import { useEffect, useRef, useState } from "react";

const exact = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rupees = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const KEY = "me:odometer:";

/** SwiftUI's `.smooth`: a spring with no bounce, so a roll never shows a digit the value never had. */
function smooth(t: number) {
  const w = 2 * Math.PI * 1.25; // tuned so the curve settles by t = 1
  return Math.min(1, 1 - Math.exp(-w * t) * (1 + w * t));
}

/** How far digit `position` (0 = the last digit) has turned at `magnitude`, carrying from the digits below. */
function roll(position: number, magnitude: number): number {
  if (position === 0) return magnitude % 10;
  const digit = Math.floor(magnitude / 10 ** position) % 10;
  const lower = roll(position - 1, magnitude);
  return digit + (lower >= 9 ? lower - 9 : 0);
}

/**
 * Money as an odometer: every digit rolls on its own slot like a mechanical counter, carrying from the low digits up
 * so unchanged digits never move, with softened slot edges while rolling, a small raised "Rs", dimmed cents and a
 * separate sign. Give it `track` and it remembers the last value it showed there: the next visit rolls from that
 * value, and a tinted glass delta chip (sage up, red down) buds out beside the figure for a moment.
 */
export default function Amount({
  value,
  className = "",
  sign = false,
  whole = false,
  track,
}: {
  value: number;
  className?: string;
  /** Show "+" for positive values. */
  sign?: boolean;
  /** Whole rupees, no cents. */
  whole?: boolean;
  /** A name for this figure, so it can roll from what it showed last time. */
  track?: string;
}) {
  const nf = whole ? rupees : exact;
  const scale = whole ? 1 : 100; // what the last digit counts: rupees or cents
  const target = Math.round(Math.abs(value) * scale);
  const [shown, setShown] = useState(target);
  const [delta, setDelta] = useState<number | null>(null);
  const [rolling, setRolling] = useState(false);
  const raf = useRef(0);

  useEffect(() => {
    let from = target;
    if (track) {
      try {
        const prev = sessionStorage.getItem(KEY + track);
        if (prev !== null) from = Math.round(Math.abs(Number(prev)) * scale);
        sessionStorage.setItem(KEY + track, String(value));
        if (prev !== null && Number(prev) !== value) {
          setDelta(value - Number(prev));
          const t = setTimeout(() => setDelta(null), 1600 + 600);
          return animate(from, () => clearTimeout(t));
        }
      } catch {}
    }
    return animate(from);

    function animate(start: number, cleanup?: () => void) {
      const change = target - start;
      if (change === 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setShown(target);
        return cleanup;
      }
      // A roll grows gently with the size of the change.
      const duration = Math.min(1200, 500 + Math.sqrt(Math.abs(change)) * 10);
      const t0 = performance.now();
      setShown(start);
      setRolling(true);
      const step = (now: number) => {
        const p = smooth((now - t0) / duration);
        setShown(start + change * p);
        if (p < 1) raf.current = requestAnimationFrame(step);
        else { setShown(target); setRolling(false); }
      };
      raf.current = requestAnimationFrame(step);
      return () => { cancelAnimationFrame(raf.current); cleanup?.(); };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, track]);

  // Lay out for the larger of where it is and where it's going, so no digit is cut off mid-roll.
  const layout = nf.format(Math.max(Math.round(shown), target) / scale);
  const digits = layout.replace(/\D/g, "").length;
  const prefix = !target ? "" : value < 0 ? "−" : sign ? "+" : "";
  const point = layout.includes(".") ? layout.indexOf(".") : layout.length;
  let place = digits; // counts down to 0 across the string

  return (
    <span className={`money odo ${rolling ? "is-rolling" : ""} ${className}`} aria-label={`Rs ${prefix}${nf.format(Math.abs(value))}`} role="text">
      <span className="rs" aria-hidden>Rs</span>
      {prefix && <span aria-hidden>{prefix}</span>}
      <span className="odo-tape" aria-hidden>
        {layout.split("").map((ch, i) => {
          const cents = i > point;
          if (!/\d/.test(ch)) return <span key={`l${i}`} className={cents || ch === "." ? "cents" : ""}>{ch}</span>;
          const position = --place;
          const r = roll(position, shown);
          const current = Math.floor(r) % 10, fraction = r - Math.floor(r);
          return (
            <span key={`d${position}`} className={`odo-slot ${cents ? "cents" : ""}`} style={{ "--f": fraction } as React.CSSProperties}>
              <span className="odo-face" style={{ translate: `0 ${-fraction * 100}%` }}>{current}</span>
              <span className="odo-face" style={{ translate: `0 ${(1 - fraction) * 100}%` }}>{(current + 1) % 10}</span>
              <span className="odo-sizer">0</span>
            </span>
          );
        })}
      </span>
      <span className={`odo-delta-room ${delta !== null ? "is-out" : ""}`} aria-hidden>
        {delta !== null && (
          <span className={`odo-delta sp-glass ${delta >= 0 ? "is-up" : "is-down"}`}>
            {delta >= 0 ? "↗ +" : "↘ −"}{nf.format(Math.abs(delta))}
          </span>
        )}
      </span>
    </span>
  );
}

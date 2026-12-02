"use client";
// Ported from SwiftPieces HoldToConfirm. Copyright (c) 2026 Saivion Hayes. MIT + Commons Clause:
// may be used as part of this app; the component itself may not be sold or redistributed.
import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

const HOLD_MS = 1200;
const buzz = (ms: number | number[]) => {
  try { navigator.vibrate?.(ms); } catch {}
};

/**
 * Hold to confirm, in liquid glass, for destructive actions. Press and hold: the tint wells out of the leading puck
 * and sweeps through the glass, passing three milestone dots with rising haptics and inverting the label under it.
 * Letting go or sliding off drains it back. Completing turns the capsule sage, morphs the label and buds a check
 * bubble out of its end, then submits the form it sits in. Keyboard: hold Space or Enter. Assistive tech: activate.
 */
export default function HoldToConfirm({ title, committedTitle, tint = "var(--out)" }: { title: string; committedTitle?: string; tint?: string }) {
  const [phase, setPhase] = useState<"idle" | "holding" | "committed">("idle");
  const button = useRef<HTMLButtonElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  // A key hold is in progress or just ended, so the click the key synthesises is not an assistive activation.
  const keyed = useRef(false);
  const { pending } = useFormStatus();

  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => clear, []);

  function commit() {
    clear();
    setPhase("committed");
    buzz([10, 30, 20]);
    button.current?.form?.requestSubmit();
  }
  function start() {
    if (phase !== "idle" || pending) return;
    setPhase("holding");
    buzz(6);
    // Three milestones with rising haptics, then the commit.
    timers.current = [
      setTimeout(() => buzz(8), HOLD_MS * 0.25),
      setTimeout(() => buzz(12), HOLD_MS * 0.5),
      setTimeout(() => buzz(16), HOLD_MS * 0.75),
      setTimeout(commit, HOLD_MS),
    ];
  }
  function cancel() {
    if (phase !== "holding") return;
    clear();
    setPhase("idle");
  }

  const label = phase === "committed" && committedTitle ? committedTitle : title;
  const face = (
    <>
      <span className="htc-puck-icon" aria-hidden>
        <svg width="20" height="20" viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
      <span key={label} className="htc-label">{label}</span>
      <span className="htc-dots" aria-hidden><i /><i /><i /></span>
    </>
  );

  return (
    <button
      ref={button}
      type="button"
      className={`htc is-${phase}`}
      style={{ "--htc-tint": tint } as React.CSSProperties}
      aria-label={`${title}. Press and hold to confirm.`}
      disabled={pending && phase !== "committed"}
      onPointerDown={(e) => { if (e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); start(); } }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); keyed.current = true; if (!e.repeat) start(); } }}
      onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); cancel(); setTimeout(() => { keyed.current = false; }, 0); } }}
      // Assistive activation (no pointer, no key hold) confirms directly.
      onClick={(e) => { if (e.detail === 0 && !keyed.current && phase === "idle") commit(); }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="htc-row">
        <span className="htc-capsule sp-glass">
          <span className="htc-face">{face}</span>
          {/* The channel the tint sweeps through: it carries the face again in the ink, so the label inverts under it. */}
          <span className="htc-fill" aria-hidden><span className="htc-face htc-ink">{face}</span></span>
        </span>
        <span className={`htc-slot ${phase === "committed" ? "is-out" : ""}`} aria-hidden>
          <span className="htc-bubble sp-glass">
            <svg width="22" height="22" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="#141414" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
        </span>
      </span>
    </button>
  );
}

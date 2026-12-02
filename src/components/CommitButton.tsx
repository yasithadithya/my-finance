"use client";
// Ported from SwiftPieces CommitButton. Copyright (c) 2026 Saivion Hayes. MIT + Commons Clause:
// may be used as part of this app; the component itself may not be sold or redistributed.
import { useLayoutEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

type Phase = "idle" | "loading" | "success" | "error";

const haptic = (pattern: number | number[]) => {
  try { navigator.vibrate?.(pattern); } catch {}
};

/**
 * Liquid glass submit button whose whole lifecycle follows its form's server action. While the action runs the
 * tinted capsule draws in around its label and a glass bubble buds out of its end carrying a spinning ring, so it
 * can't be tapped twice. On success the ring closes on a check and both turn sage, then the bubble melts home as the
 * label morphs to `successTitle`. An `error` morphs the label to the message on butter glass, turns the bubble into
 * a retry and shakes.
 */
export default function CommitButton({
  title,
  successTitle,
  error,
  name,
  value,
  variant = "prominent",
  className = "",
}: {
  title: string;
  /** What the label says on success, with a check beside it. Omit to keep the check in its bubble. */
  successTitle?: string;
  /** The action's error message, if it returned one. */
  error?: string;
  /** Submitter name/value, so two buttons in one form each know which one is running. */
  name?: string;
  value?: string;
  /** "prominent" is signal-tinted glass; "plain" is clear glass with signal ink. */
  variant?: "prominent" | "plain";
  className?: string;
}) {
  const status = useFormStatus();
  // Only the button that submitted runs, when a form has two.
  const mine = status.pending && (!name || status.data?.get(name) === (value ?? ""));
  // The outcome of the last run. Loading is never stored: it is read from the form on every render, because a state
  // update while the action runs re-renders without the pending flag and would end the loading state early.
  const [outcome, setOutcome] = useState<Exclude<Phase, "loading">>(error ? "error" : "idle");
  const phase: Phase = mine ? "loading" : outcome;
  const [shakes, setShakes] = useState(0);
  const [bloomed, setBloomed] = useState(false);
  const was = useRef(false);
  const label = useRef<HTMLSpanElement>(null);
  const [labelWidth, setLabelWidth] = useState(0);

  // The choreography, in beats: glass first, then the content, then the outcome lands with its haptic. Before
  // paint, so the frame between the end of the run and its outcome never flashes the idle button.
  useLayoutEffect(() => {
    if (mine) { was.current = true; return; }
    if (!was.current) return;
    was.current = false;
    setBloomed(false);
    if (error) {
      setOutcome("error");
      const t = setTimeout(() => { setShakes((n) => n + 1); haptic([12, 40, 12]); }, 140);
      return () => clearTimeout(t);
    }
    setOutcome("success");
    const timers = [
      setTimeout(() => haptic(10), 260),
      setTimeout(() => setBloomed(true), 580),
      setTimeout(() => { setOutcome("idle"); setBloomed(false); }, 580 + 900),
    ];
    return () => timers.forEach(clearTimeout);
  }, [mine, error]);

  const shown = phase === "error" && error ? error : phase === "success" && bloomed && successTitle ? successTitle : title;
  const working = phase === "loading" || (phase === "success" && !(bloomed && successTitle));
  const bubbleOut = working || phase === "error";
  const showsCheck = phase === "success" && bloomed && !!successTitle;

  // The capsule draws in around its label while it works; measured so the width can spring between the two.
  useLayoutEffect(() => {
    if (label.current) setLabelWidth(label.current.scrollWidth);
  }, [shown, showsCheck]);

  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={working || phase === "success"}
      aria-busy={working || undefined}
      className={`commit ${variant === "plain" ? "is-plain" : ""} is-${phase} ${className}`}
    >
      <span className="commit-row" key={shakes} data-shake={shakes > 0 || undefined}>
        <span
          className="commit-capsule sp-glass"
          style={{ width: working ? labelWidth + 56 : "100%" }}
        >
          <span ref={label} className="commit-label">
            {showsCheck && (
              <svg className="commit-check-inline" width="17" height="17" viewBox="0 0 24 24" aria-hidden>
                <path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
            <span key={shown} className="commit-text">{shown}</span>
          </span>
        </span>
        <span className={`commit-slot ${bubbleOut ? "is-out" : ""}`} aria-hidden>
          <span className="commit-bubble sp-glass">
            {phase === "error" ? (
              <svg width="18" height="18" viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            ) : (
              <svg className="commit-ring" width="26" height="26" viewBox="0 0 26 26">
                <circle className="commit-track" cx="13" cy="13" r="11.5" />
                <circle className="commit-arc" cx="13" cy="13" r="11.5" pathLength="100" />
                <path className="commit-check" d="M8.2 13.4l3.2 3.2 6.4-7" pathLength="100" />
              </svg>
            )}
          </span>
        </span>
      </span>
      <span className="sr-only" aria-live="polite">
        {phase === "loading" ? "Saving" : phase === "success" ? successTitle ?? "Done" : phase === "error" ? error : ""}
      </span>
    </button>
  );
}

"use client";
// Ported from SwiftPieces TaskRow (its check control). Copyright (c) 2026 Saivion Hayes. MIT + Commons Clause:
// may be used as part of this app; the component itself may not be sold or redistributed.
import { useFormStatus } from "react-dom";

/**
 * The TaskRow check as a form submit button: a 28pt glass bubble in a 44pt target. Open, it is clear glass with a
 * faint ring; done, it takes the sage tint with an ink check. Tapping it completes at once (the ink stamp flashes,
 * the check draws and the bubble pops) while the save runs, and it stays locked with a thin spinning ring until the
 * server answers, so a payment can't be ticked twice. Tapping a done check clears it the same way.
 */
export default function TaskCheck({ done, label, title }: { done: boolean; label: string; title?: string }) {
  const { pending } = useFormStatus();
  // While saving, show where it is going.
  const shown = pending ? !done : done;
  return (
    <button
      type="submit"
      className={`task-check ${shown ? "is-done" : ""} ${pending ? "is-pending" : ""} ${pending && !done ? "is-completing" : ""}`}
      aria-label={label}
      title={title}
      aria-pressed={done}
      aria-busy={pending || undefined}
      disabled={pending}
    >
      <TaskBubble done={shown} />
    </button>
  );
}

/** The bubble alone, for a row that opens a form instead of submitting one. */
export function TaskBubble({ done = false }: { done?: boolean }) {
  return (
    <span className={`task-bubble sp-glass ${done ? "is-done" : ""}`} aria-hidden>
      <span className="task-stamp" />
      <svg viewBox="0 0 28 28" width="28" height="28">
        <path className="task-mark" d="M8.1 14.6 12.3 18.8 20.2 10.4" pathLength="100" />
      </svg>
      <svg className="task-spin" viewBox="0 0 36 36" width="36" height="36">
        <circle cx="18" cy="18" r="16.5" pathLength="100" />
      </svg>
    </span>
  );
}

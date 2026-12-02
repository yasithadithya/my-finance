"use client";

import { useFormStatus } from "react-dom";

/**
 * Submit button that locks itself while its form's server action runs, so a
 * second tap can't send the same payment twice. Shows a spinner meanwhile.
 */
export default function PendingButton({
  className,
  children,
  pendingText,
  ...rest
}: {
  className?: string;
  children: React.ReactNode;
  /** Label while saving. Omit for icon buttons (the spinner replaces the icon). */
  pendingText?: string;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type" | "disabled">) {
  const { pending } = useFormStatus();
  return (
    <button
      {...rest}
      type="submit"
      className={`${className ?? ""} ${pending ? "is-pending" : ""}`}
      disabled={pending}
      aria-busy={pending || undefined}
    >
      {pending ? (
        <>
          <span className="spinner" aria-hidden />
          {pendingText && <span>{pendingText}</span>}
          <span className="sr-only">Saving…</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}

"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Icon, ICONS } from "@/components/Icons";

/** A "…" button that opens a small menu of links. Closes on a tap outside, on Escape and after choosing. */
export default function MoreMenu({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = () => ref.current?.removeAttribute("open");
    const onPointer = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !ref.current?.open) return;
      close();
      ref.current.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <details ref={ref} className="more-menu">
      <summary className="btn-icon cursor-pointer text-accent" aria-label={label}>
        <Icon d={ICONS.more} size={22} strokeWidth={3} />
      </summary>
      <div className="more-list" onClick={() => ref.current?.removeAttribute("open")}>{children}</div>
    </details>
  );
}

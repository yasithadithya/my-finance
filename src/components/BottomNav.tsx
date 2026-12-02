"use client";
// Ported from SwiftPieces FloatingDock. Copyright (c) 2026 Saivion Hayes. MIT + Commons Clause:
// may be used as part of this app; the component itself may not be sold or redistributed.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon, ICONS } from "@/components/Icons";

const items = [
  { href: "/", title: "Home", icon: ICONS.home },
  { href: "/pay", title: "Pay", icon: ICONS.calendar },
  { href: "/add", title: "Add", icon: ICONS.plus },
  { href: "/transactions", title: "History", icon: ICONS.history },
  { href: "/accounts", title: "Accounts", icon: ICONS.wallet },
];

const isActive = (href: string, path: string) => (href === "/" ? path === "/" : path.startsWith(href));

/** A light tick where the platform has one (Android); iOS Safari has no web haptics. */
const tick = () => {
  try { navigator.vibrate?.(8); } catch {}
};

/**
 * Floating liquid glass dock: every item is its own glass bubble, resting apart, and the selected one floods with
 * the signal tint. Drag across it and the item under the finger rises like a key while a glass name bubble buds out
 * above it; releasing goes there. The dock tucks away while scrolling down and comes back on the way up.
 */
export default function BottomNav() {
  const path = usePathname();
  const router = useRouter();
  const row = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const start = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  const [pressed, setPressed] = useState<number | null>(null);
  const [scrubbing, setScrubbing] = useState<number | null>(null);
  // The item the name bubble is over. It outlasts the scrub, so the bubble melts home into the item it last named.
  const [named, setNamed] = useState(0);
  const [tucked, setTucked] = useState(false);

  // Tuck on scroll down, return on scroll up or near the top.
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 6) return;
      setTucked(y > last && y > 80);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => setTucked(false), [path]);

  /** The item whose centre is nearest x: the bubbles rest apart, so a scrub never drops out over a gap. */
  function nearest(x: number) {
    let best = 0, dist = Infinity;
    itemRefs.current.forEach((el, i) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - x);
      if (d < dist) { dist = d; best = i; }
    });
    return best;
  }

  function onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY };
    suppressClick.current = false;
    setPressed(nearest(e.clientX));
    row.current?.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!start.current) return;
    const travelled = Math.abs(e.clientX - start.current.x) > 8 || Math.abs(e.clientY - start.current.y) > 8;
    if (!travelled && scrubbing === null) return;
    const i = nearest(e.clientX);
    setPressed(null);
    if (i !== scrubbing) {
      setScrubbing(i);
      setNamed(i);
      tick();
    }
  }
  function onPointerUp() {
    if (!start.current) return;
    start.current = null;
    if (scrubbing !== null) {
      // A scrub commits on release; the click that follows is swallowed so it can't pick the item under the pointer twice.
      suppressClick.current = true;
      const to = items[scrubbing].href;
      if (!isActive(to, path)) router.push(to);
    }
    setScrubbing(null);
    setPressed(null);
  }
  function onPointerCancel() {
    start.current = null;
    setScrubbing(null);
    setPressed(null);
  }

  const out = scrubbing !== null;
  const namedEl = itemRefs.current[named];
  const x = namedEl ? namedEl.offsetLeft + namedEl.offsetWidth / 2 : 0;

  return (
    <nav className={`dock ${tucked ? "is-tucked" : ""}`} aria-label="Tab bar" aria-hidden={tucked || undefined}>
      <div
        ref={row}
        className="dock-row sp-group"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onClickCapture={(e) => {
          if (suppressClick.current) {
            e.preventDefault();
            e.stopPropagation();
            suppressClick.current = false;
          }
        }}
      >
        {/* Under the items, so the bubble melting home slips in behind its item's icon. */}
        <span
          className={`dock-name sp-glass ${out ? "" : "is-home"}`}
          style={{ "--x": `${x}px` } as React.CSSProperties}
          aria-hidden
        >
          {items[named].title}
        </span>
        {items.map((it, i) => {
          const active = isActive(it.href, path);
          return (
            <Link
              key={it.href}
              ref={(el) => { itemRefs.current[i] = el; }}
              href={it.href}
              aria-label={it.title}
              aria-current={active ? "page" : undefined}
              draggable={false}
              className={`dock-item sp-glass ${scrubbing === i ? "is-hovered" : ""} ${pressed === i ? "is-pressed" : ""}`}
            >
              <Icon d={it.icon} size={21} strokeWidth={active ? 2.4 : 2.1} />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

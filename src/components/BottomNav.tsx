"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, ICONS } from "@/components/Icons";

const items = [
  { href: "/", label: "Home", icon: ICONS.home },
  { href: "/pay", label: "Pay", icon: ICONS.calendar },
  { href: "/transactions", label: "History", icon: ICONS.history },
  { href: "/accounts", label: "Accounts", icon: ICONS.wallet },
];

/** iOS 26 floating Liquid Glass tab bar, with "add" as its own round tinted-glass button. */
export default function BottomNav() {
  const path = usePathname();
  const addActive = path.startsWith("/add");
  return (
    <nav
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20"
      style={{ paddingBottom: "max(0.875rem, env(safe-area-inset-bottom))" }}
    >
      <div className="pointer-events-auto mx-auto flex max-w-md items-center gap-2.5 px-4">
        <ul className="navbar grid flex-1 grid-cols-4 rounded-full p-1">
          {items.map((it) => {
            const active = it.href === "/" ? path === "/" : path.startsWith(it.href);
            return (
              <li key={it.href}>
                <Link
                  href={it.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center gap-0.5 rounded-full py-1.5 text-[10px] font-medium transition-colors duration-300 ${
                    active ? "tab-lens text-accent" : "text-text active:opacity-60"
                  }`}
                >
                  <Icon d={it.icon} size={24} strokeWidth={active ? 2.1 : 1.8} />
                  {it.label}
                </Link>
              </li>
            );
          })}
        </ul>
        <Link
          href="/add"
          aria-label="Add transaction"
          aria-current={addActive ? "page" : undefined}
          className="glass-tint grid h-[3.875rem] w-[3.875rem] shrink-0 place-items-center rounded-full transition-transform duration-200 active:scale-90"
        >
          <Icon d={ICONS.plus} size={26} strokeWidth={2.2} />
        </Link>
      </div>
    </nav>
  );
}

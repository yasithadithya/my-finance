"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, ICONS } from "@/components/Icons";

const items = [
  { href: "/", title: "Home", icon: ICONS.home },
  { href: "/pay", title: "Pay", icon: ICONS.calendar },
  { href: "/add", title: "Add", icon: ICONS.plus },
  { href: "/transactions", title: "History", icon: ICONS.history },
  { href: "/accounts", title: "Accounts", icon: ICONS.wallet },
];

const isActive = (href: string, path: string) => (href === "/" ? path === "/" : path.startsWith(href));

/** Solid tab bar, always in place. Its height is --nav-h, which the page's bottom padding uses too. */
export default function BottomNav() {
  const path = usePathname();
  return (
    <nav className="tabbar" aria-label="Main">
      <ul>
        {items.map((it) => {
          const active = isActive(it.href, path);
          return (
            <li key={it.href}>
              <Link href={it.href} aria-current={active ? "page" : undefined}>
                <Icon d={it.icon} size={23} strokeWidth={active ? 2.4 : 2} />
                {it.title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

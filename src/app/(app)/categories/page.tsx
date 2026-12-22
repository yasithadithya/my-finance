import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { loadCategories } from "@/lib/categories";
import { colorOf, iconPath } from "@/lib/categoryLook";
import { lkr } from "@/lib/format";
import PageHeader, { AddAction } from "@/components/PageHeader";
import NeedsMigration from "@/components/NeedsMigration";
import { Icon, RowChevron } from "@/components/Icons";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const categories = await loadCategories(await createClient());
  return (
    <div className="page-in space-y-6">
      <PageHeader
        title="Categories"
        back={{ href: "/accounts", label: "Accounts" }}
        action={categories && <AddAction href="/categories/new" label="New category" />}
      />
      {!categories ? (
        <NeedsMigration />
      ) : categories.length === 0 ? (
        <p className="card p-5 text-[0.9375rem] text-muted">
          No categories yet. <Link href="/categories/new" className="link">Add one</Link>
        </p>
      ) : (
        <ul className="ledger">
          {categories.map((c) => (
            <li key={c.id}>
              <Link href={`/categories/${c.id}`} className={`flex items-center gap-3.5 px-4 py-3 ${c.hidden ? "opacity-55" : ""}`}>
                <span className="avatar text-white" style={{ background: colorOf(c.color) }} aria-hidden>
                  <Icon d={iconPath(c.icon)} size={19} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.9375rem] font-medium">{c.name}{c.hidden && " (hidden)"}</span>
                  {c.budget && <span className="num block truncate text-[0.8125rem] text-muted">{lkr(c.budget)} a month</span>}
                </span>
                <RowChevron />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

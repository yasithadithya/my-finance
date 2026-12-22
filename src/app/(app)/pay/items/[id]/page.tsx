import PageHeader from "@/components/PageHeader";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccounts } from "@/lib/data";
import { loadCategories } from "@/lib/categories";
import { deleteRecurringItem } from "@/app/actions";
import { RecurringForm } from "@/components/Forms";
import type { RecurringItem } from "@/lib/types";
import HoldToConfirm from "@/components/HoldToConfirm";

export const dynamic = "force-dynamic";

export default async function EditItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data }, accounts, categories] = await Promise.all([
    supabase.from("recurring_items").select("*").eq("id", id).maybeSingle(),
    getAccounts(),
    loadCategories(supabase),
  ]);
  if (!data) notFound();
  const item = { ...(data as RecurringItem), amount: Number(data.amount) };

  return (
    <div className="page-in space-y-6">
      <div className="space-y-5">
        <PageHeader title={item.name} back={{ href: "/pay/items", label: "Fixed payments" }} />
        <RecurringForm initial={item} accounts={accounts.map(({ id, name }) => ({ id, name }))} categories={categories} />
      </div>
      <form action={deleteRecurringItem}>
        <input type="hidden" name="id" value={item.id} />
        <HoldToConfirm title="Hold to delete fixed payment" committedTitle="Deleted" />
        <p className="hint mt-2 text-center">Past payments stay in your history. To stop it, turn off Active instead.</p>
      </form>
    </div>
  );
}

import { loadAccounts } from "@/lib/data";
import { loadCategories } from "@/lib/categories";
import { createClient } from "@/lib/supabase/server";
import { RecurringForm } from "@/components/Forms";
import PageHeader from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function NewItemPage() {
  const supabase = await createClient();
  const [accounts, categories] = await Promise.all([loadAccounts(supabase), loadCategories(supabase)]);
  return (
    <div className="page-in space-y-5">
      <PageHeader title="New payment" back={{ href: "/pay/items", label: "Fixed payments" }} />
      <RecurringForm accounts={accounts.map(({ id, name, type }) => ({ id, name, type }))} categories={categories} />
    </div>
  );
}

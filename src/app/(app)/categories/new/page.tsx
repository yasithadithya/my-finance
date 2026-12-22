import { createClient } from "@/lib/supabase/server";
import { loadCategories } from "@/lib/categories";
import CategoryForm from "@/components/CategoryForm";
import NeedsMigration from "@/components/NeedsMigration";
import PageHeader from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function NewCategoryPage() {
  const categories = await loadCategories(await createClient());
  return (
    <div className="page-in space-y-5">
      <PageHeader title="New category" back={{ href: "/categories", label: "Categories" }} />
      {categories ? <CategoryForm nextOrder={Math.max(0, ...categories.map((c) => c.sort_order)) + 1} /> : <NeedsMigration />}
    </div>
  );
}

import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadCategories } from "@/lib/categories";
import CategoryForm from "@/components/CategoryForm";
import PageHeader from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function EditCategoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const category = (await loadCategories(await createClient()))?.find((c) => c.id === id);
  if (!category) notFound();
  return (
    <div className="page-in space-y-5">
      <PageHeader title={category.name} back={{ href: "/categories", label: "Categories" }} />
      <CategoryForm initial={category} />
    </div>
  );
}

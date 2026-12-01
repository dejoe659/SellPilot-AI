import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ProductForm } from "@/components/inventory/product-form";
import { PageHeader } from "@/components/ui/page";
import { MANAGER_UP, hasRole, requireBusiness } from "@/lib/auth/context";
import { withUser } from "@/lib/db";

export const metadata: Metadata = { title: "Add product" };

export default async function NewProductPage() {
  const ctx = await requireBusiness();
  if (!hasRole(ctx.role, MANAGER_UP)) redirect("/dashboard/inventory");

  const { rows: categories } = await withUser(ctx.user.id, (db) =>
    db.query("select id, name from categories where business_id=$1 order by name", [ctx.business.id]),
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Add product" subtitle="Add an item you sell and set its starting stock." />
      <ProductForm categories={categories} />
    </div>
  );
}

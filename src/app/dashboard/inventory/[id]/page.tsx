import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ProductForm } from "@/components/inventory/product-form";
import { PageHeader } from "@/components/ui/page";
import { ActionForm } from "@/components/ui/action-form";
import { archiveProduct } from "@/lib/actions/inventory";
import { MANAGER_UP, hasRole, requireBusiness } from "@/lib/auth/context";
import { withUser } from "@/lib/db";
import { num, uuid } from "@/lib/validation";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireBusiness();
  if (!hasRole(ctx.role, MANAGER_UP)) redirect("/dashboard/inventory");

  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();

  const { product, categories } = await withUser(ctx.user.id, async (db) => {
    const [p, c] = await Promise.all([
      db.query("select * from products where id=$1 and business_id=$2 and is_active", [id, ctx.business.id]),
      db.query("select id, name from categories where business_id=$1 order by name", [ctx.business.id]),
    ]);
    return { product: p.rows[0], categories: c.rows };
  });
  if (!product) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Edit product" subtitle={product.name} />
      <ProductForm
        categories={categories}
        product={{
          id: product.id,
          name: product.name,
          sku: product.sku,
          category_id: product.category_id,
          cost_price: num(product.cost_price),
          selling_price: num(product.selling_price),
          stock_quantity: num(product.stock_quantity),
          low_stock_threshold: num(product.low_stock_threshold),
          unit: product.unit,
          description: product.description,
        }}
      />

      <div className="card flex flex-col items-start justify-between gap-3 border-red-100 p-5 sm:flex-row sm:items-center">
        <div>
          <p className="font-semibold text-navy-950">Archive this product</p>
          <p className="text-sm text-navy-500">It will no longer appear for new sales. Past sales and receipts keep their history.</p>
        </div>
        <ActionForm
          action={archiveProduct}
          fields={{ id: product.id }}
          confirmText="Archive this product? It will no longer be available for new sales."
          buttonClassName="btn border border-red-200 text-red-600 hover:bg-red-50"
        >
          Archive
        </ActionForm>
      </div>
    </div>
  );
}

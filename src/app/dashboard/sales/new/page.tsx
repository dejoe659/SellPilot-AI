import type { Metadata } from "next";
import { SaleForm } from "@/components/sales/sale-form";
import { PageHeader } from "@/components/ui/page";
import { requireBusiness } from "@/lib/auth/context";
import { withUser } from "@/lib/db";
import { num } from "@/lib/validation";

export const metadata: Metadata = { title: "New sale" };

export default async function NewSalePage() {
  const ctx = await requireBusiness();

  // Note: cost price is deliberately NOT sent to the browser.
  const { products, customers } = await withUser(ctx.user.id, async (db) => {
    const [p, c] = await Promise.all([
      db.query(
        `select id, name, sku, unit, selling_price, stock_quantity
           from products where business_id=$1 and is_active and stock_quantity > 0 order by name limit 1000`,
        [ctx.business.id],
      ),
      db.query("select id, name from customers where business_id=$1 order by name limit 1000", [ctx.business.id]),
    ]);
    return { products: p.rows, customers: c.rows };
  });

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="New sale" subtitle="Add products, take payment and print a receipt." />
      <SaleForm
        customers={customers}
        products={products.map((p) => ({
          id: p.id,
          name: p.name,
          sku: p.sku,
          unit: p.unit,
          price: num(p.selling_price),
          stock: num(p.stock_quantity),
        }))}
      />
    </div>
  );
}

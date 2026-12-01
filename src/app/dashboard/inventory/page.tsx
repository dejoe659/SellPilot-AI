import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { CategoryManager } from "@/components/inventory/category-manager";
import { Badge, EmptyState, PageHeader, TableCard, td, th } from "@/components/ui/page";
import { MANAGER_UP, hasRole, requireBusiness } from "@/lib/auth/context";
import { cn } from "@/lib/cn";
import { withUser } from "@/lib/db";
import { formatNaira, formatNumber } from "@/lib/format";
import { num } from "@/lib/validation";

export const metadata: Metadata = { title: "Inventory" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; filter?: string }>;
}) {
  const ctx = await requireBusiness();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const category = sp.category && UUID.test(sp.category) ? sp.category : null;
  const lowOnly = sp.filter === "low";
  const canEdit = hasRole(ctx.role, MANAGER_UP);

  const { products, categories } = await withUser(ctx.user.id, async (db) => {
    const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
    const [p, c] = await Promise.all([
      db.query(
        `select p.id, p.name, p.sku, p.unit, p.selling_price, p.cost_price, p.stock_quantity,
                p.low_stock_threshold, cat.name as category
           from products p left join categories cat on cat.id = p.category_id
          where p.business_id = $1 and p.is_active
            and ($2 = '' or p.name ilike $3 or p.sku ilike $3)
            and ($4::uuid is null or p.category_id = $4)
            and ($5 = false or p.stock_quantity <= p.low_stock_threshold)
          order by p.name
          limit 300`,
        [ctx.business.id, q, like, category, lowOnly],
      ),
      db.query(
        `select c.id, c.name, count(p.id) filter (where p.is_active)::int as count
           from categories c left join products p on p.category_id = c.id and p.business_id = c.business_id
          where c.business_id = $1 group by c.id order by c.name`,
        [ctx.business.id],
      ),
    ]);
    return { products: p.rows, categories: c.rows as { id: string; name: string; count: number }[] };
  });

  const filterHref = (params: Record<string, string | null>) => {
    const u = new URLSearchParams();
    const merged = { q: q || null, category, filter: lowOnly ? "low" : null, ...params };
    Object.entries(merged).forEach(([k, v]) => v && u.set(k, v));
    const s = u.toString();
    return `/dashboard/inventory${s ? `?${s}` : ""}`;
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Inventory"
        subtitle="Products, stock levels and low-stock alerts."
        action={
          canEdit && (
            <Link href="/dashboard/inventory/new" className="btn-primary">
              <Plus className="h-4 w-4" /> Add product
            </Link>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <div className="min-w-0 space-y-4">
          <form className="flex flex-col gap-2 sm:flex-row" role="search">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-300" />
              <input name="q" defaultValue={q} placeholder="Search by name or SKU" className="input pl-10" />
            </div>
            <select name="category" defaultValue={category ?? ""} className="input sm:w-48" aria-label="Category">
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {lowOnly && <input type="hidden" name="filter" value="low" />}
            <button className="btn-ghost">Search</button>
          </form>

          <div className="flex gap-2 text-sm">
            <Link
              href={filterHref({ filter: null })}
              className={cn("rounded-full px-3.5 py-1.5 font-medium transition", !lowOnly ? "bg-navy-950 text-white" : "bg-white text-navy-500 hover:text-navy-900")}
            >
              All products
            </Link>
            <Link
              href={filterHref({ filter: "low" })}
              className={cn("rounded-full px-3.5 py-1.5 font-medium transition", lowOnly ? "bg-amber-500 text-white" : "bg-white text-navy-500 hover:text-navy-900")}
            >
              Low stock
            </Link>
          </div>

          <TableCard>
            {products.length === 0 ? (
              <EmptyState
                title={q || category || lowOnly ? "No matching products" : "No products yet"}
                text={q || category || lowOnly ? "Try a different search or filter." : "Add your first product to start tracking stock and recording sales."}
                href={canEdit && !q && !category && !lowOnly ? "/dashboard/inventory/new" : undefined}
                cta="Add product"
              />
            ) : (
              <table className="min-w-full divide-y divide-navy-50">
                <thead className="bg-navy-50/50">
                  <tr>
                    <th className={th}>Product</th>
                    <th className={th}>Category</th>
                    {canEdit && <th className={cn(th, "text-right")}>Cost</th>}
                    <th className={cn(th, "text-right")}>Price</th>
                    <th className={cn(th, "text-right")}>Stock</th>
                    <th className={th}>Status</th>
                    {canEdit && <th className={th} />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-50">
                  {products.map((p) => {
                    const stock = num(p.stock_quantity);
                    const out = stock === 0;
                    const low = !out && stock <= num(p.low_stock_threshold);
                    return (
                      <tr key={p.id} className="transition hover:bg-navy-50/40">
                        <td className={td}>
                          <p className="font-medium text-navy-900">{p.name}</p>
                          {p.sku && <p className="text-xs text-navy-400">{p.sku}</p>}
                        </td>
                        <td className={td}>{p.category ?? <span className="text-navy-300">-</span>}</td>
                        {canEdit && <td className={cn(td, "text-right")}>{formatNaira(num(p.cost_price))}</td>}
                        <td className={cn(td, "text-right font-medium text-navy-900")}>{formatNaira(num(p.selling_price))}</td>
                        <td className={cn(td, "text-right")}>
                          {formatNumber(stock)} <span className="text-xs text-navy-400">{p.unit}</span>
                        </td>
                        <td className={td}>
                          <Badge tone={out ? "red" : low ? "amber" : "green"}>{out ? "Out of stock" : low ? "Low stock" : "In stock"}</Badge>
                        </td>
                        {canEdit && (
                          <td className={cn(td, "text-right")}>
                            <Link href={`/dashboard/inventory/${p.id}`} className="font-semibold text-electric-600 hover:text-electric-700">
                              Edit
                            </Link>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </TableCard>
        </div>

        {canEdit && <CategoryManager categories={categories} />}
      </div>
    </div>
  );
}

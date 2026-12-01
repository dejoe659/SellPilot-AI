import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { Badge, EmptyState, PageHeader, TableCard, td, th } from "@/components/ui/page";
import { requireBusiness } from "@/lib/auth/context";
import { cn } from "@/lib/cn";
import { withUser } from "@/lib/db";
import { formatNaira } from "@/lib/format";
import { num } from "@/lib/validation";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; filter?: string }> }) {
  const ctx = await requireBusiness();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const owingOnly = sp.filter === "owing";

  const { rows } = await withUser(ctx.user.id, (db) =>
    db.query(
      `select c.id, c.name, c.phone,
              coalesce(sum(s.total_amount - s.amount_paid) filter (where s.status <> 'cancelled'), 0) as balance,
              count(s.id) filter (where s.status <> 'cancelled')::int as purchases
         from customers c
         left join sales s on s.customer_id = c.id and s.business_id = c.business_id
        where c.business_id = $1 and ($2 = '' or c.name ilike $3 or c.phone ilike $3)
        group by c.id
       having ($4 = false or coalesce(sum(s.total_amount - s.amount_paid) filter (where s.status <> 'cancelled'), 0) > 0)
        order by balance desc, c.name
        limit 300`,
      [ctx.business.id, q, `%${q.replace(/[\\%_]/g, "\\$&")}%`, owingOnly],
    ),
  );

  const totalOwed = rows.reduce((sum, r) => sum + num(r.balance), 0);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Customers"
        subtitle={owingOnly || totalOwed > 0 ? `${formatNaira(totalOwed)} owed to you${owingOnly ? "" : " across these customers"}.` : "Profiles, purchase history and balances."}
        action={
          <Link href="/dashboard/customers/new" className="btn-primary">
            <Plus className="h-4 w-4" /> Add customer
          </Link>
        }
      />

      <form className="mb-4 flex flex-col gap-2 sm:flex-row" role="search">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-300" />
          <input name="q" defaultValue={q} placeholder="Search by name or phone" className="input pl-10" />
        </div>
        {owingOnly && <input type="hidden" name="filter" value="owing" />}
        <button className="btn-ghost">Search</button>
      </form>

      <div className="mb-4 flex gap-2 text-sm">
        <Link href={q ? `/dashboard/customers?q=${encodeURIComponent(q)}` : "/dashboard/customers"} className={cn("rounded-full px-3.5 py-1.5 font-medium transition", !owingOnly ? "bg-navy-950 text-white" : "bg-white text-navy-500 hover:text-navy-900")}>
          All customers
        </Link>
        <Link href={`/dashboard/customers?filter=owing${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={cn("rounded-full px-3.5 py-1.5 font-medium transition", owingOnly ? "bg-red-500 text-white" : "bg-white text-navy-500 hover:text-navy-900")}>
          Owing money
        </Link>
      </div>

      <TableCard>
        {rows.length === 0 ? (
          <EmptyState
            title={q || owingOnly ? "No matching customers" : "No customers yet"}
            text={q || owingOnly ? "Try a different search or filter." : "Add customers to track what they buy and what they owe."}
            href={!q && !owingOnly ? "/dashboard/customers/new" : undefined}
            cta="Add customer"
          />
        ) : (
          <table className="min-w-full divide-y divide-navy-50">
            <thead className="bg-navy-50/50">
              <tr>
                <th className={th}>Customer</th>
                <th className={th}>Phone</th>
                <th className={cn(th, "text-right")}>Purchases</th>
                <th className={cn(th, "text-right")}>Balance owed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-50">
              {rows.map((c) => {
                const balance = num(c.balance);
                return (
                  <tr key={c.id} className="transition hover:bg-navy-50/40">
                    <td className={td}>
                      <Link href={`/dashboard/customers/${c.id}`} className="font-medium text-navy-900 hover:text-electric-600">
                        {c.name}
                      </Link>
                    </td>
                    <td className={td}>{c.phone ?? <span className="text-navy-300">-</span>}</td>
                    <td className={cn(td, "text-right")}>{c.purchases}</td>
                    <td className={cn(td, "text-right")}>{balance > 0 ? <Badge tone="red">{formatNaira(balance)}</Badge> : <span className="text-navy-300">-</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </TableCard>
    </div>
  );
}

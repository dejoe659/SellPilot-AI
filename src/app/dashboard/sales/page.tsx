import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge, EmptyState, PageHeader, TableCard, td, th } from "@/components/ui/page";
import { requireBusiness } from "@/lib/auth/context";
import { cn } from "@/lib/cn";
import { withUser } from "@/lib/db";
import { formatNaira } from "@/lib/format";
import { num } from "@/lib/validation";

export const metadata: Metadata = { title: "Sales" };

const dateTime = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });

export default async function SalesPage() {
  const ctx = await requireBusiness();

  const { rows } = await withUser(ctx.user.id, (db) =>
    db.query(
      `select s.id, s.receipt_number, s.status, s.total_amount, s.amount_paid, s.sold_at, c.name as customer
         from sales s left join customers c on c.id = s.customer_id and c.business_id = s.business_id
        where s.business_id = $1 order by s.sold_at desc limit 100`,
      [ctx.business.id],
    ),
  );

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Sales"
        subtitle="Your most recent 100 sales."
        action={
          <Link href="/dashboard/sales/new" className="btn-primary">
            <Plus className="h-4 w-4" /> New sale
          </Link>
        }
      />

      <TableCard>
        {rows.length === 0 ? (
          <EmptyState title="No sales yet" text="Record your first sale and a receipt is generated automatically." href="/dashboard/sales/new" cta="Record a sale" />
        ) : (
          <table className="min-w-full divide-y divide-navy-50">
            <thead className="bg-navy-50/50">
              <tr>
                <th className={th}>Receipt</th>
                <th className={th}>Date</th>
                <th className={th}>Customer</th>
                <th className={cn(th, "text-right")}>Total</th>
                <th className={cn(th, "text-right")}>Owing</th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-50">
              {rows.map((s) => {
                const owing = s.status === "cancelled" ? 0 : num(s.total_amount) - num(s.amount_paid);
                return (
                  <tr key={s.id} className="transition hover:bg-navy-50/40">
                    <td className={td}>
                      <Link href={`/dashboard/sales/${s.id}`} className="font-semibold text-electric-600 hover:text-electric-700">
                        {s.receipt_number}
                      </Link>
                    </td>
                    <td className={cn(td, "whitespace-nowrap")}>{dateTime.format(s.sold_at)}</td>
                    <td className={td}>{s.customer ?? <span className="text-navy-400">Walk-in</span>}</td>
                    <td className={cn(td, "text-right font-medium text-navy-900")}>{formatNaira(num(s.total_amount))}</td>
                    <td className={cn(td, "text-right")}>{owing > 0 ? formatNaira(owing) : "-"}</td>
                    <td className={td}>
                      {s.status === "cancelled" ? <Badge tone="gray">Cancelled</Badge> : owing > 0 ? <Badge tone="amber">Owing</Badge> : <Badge tone="green">Paid</Badge>}
                    </td>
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

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { Badge, EmptyState, PageHeader, TableCard, td, th } from "@/components/ui/page";
import { MANAGER_UP, hasRole, requireBusiness } from "@/lib/auth/context";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/dates";
import { withUser } from "@/lib/db";
import { formatNairaExact } from "@/lib/format";
import { num } from "@/lib/validation";
import { INVOICE_STATUS } from "@/lib/invoice-status";

export const metadata: Metadata = { title: "Invoices" };

const FILTERS = [
  { key: "all", label: "All" },
  { key: "unpaid", label: "Unpaid" },
  { key: "overdue", label: "Overdue" },
  { key: "paid", label: "Paid" },
];

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const ctx = await requireBusiness();
  if (!hasRole(ctx.role, MANAGER_UP)) redirect("/dashboard/sales");
  const { status } = await searchParams;
  const filter = FILTERS.some((f) => f.key === status) ? (status as string) : "all";

  const { rows, summary } = await withUser(ctx.user.id, async (db) => {
    const [list, sum] = await Promise.all([
      db.query(
        `select * from (
           select i.id, i.invoice_number, i.issue_date::text as issue_day, i.due_date::text as due_day, i.total_amount, i.amount_paid,
                  invoice_status_now(i.status, i.total_amount, i.amount_paid, i.due_date) as st, c.name as customer, i.created_at
             from invoices i left join customers c on c.id = i.customer_id and c.business_id = i.business_id
            where i.business_id = $1) x
          where ($2 = 'all' and true)
             or ($2 = 'unpaid' and st in ('sent','partially_paid','overdue'))
             or ($2 = 'overdue' and st = 'overdue')
             or ($2 = 'paid' and st = 'paid')
          order by created_at desc limit 100`,
        [ctx.business.id, filter],
      ),
      db.query("select get_invoice_summary($1) as s", [ctx.business.id]),
    ]);
    return { rows: list.rows, summary: sum.rows[0].s as { outstanding: number; unpaid_count: number; overdue_count: number; overdue_amount: number } };
  });

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Invoices"
        subtitle="Bill customers, download PDFs and track who has paid."
        action={
          <Link href="/dashboard/invoices/new" className="btn-primary">
            <Plus className="h-4 w-4" /> New invoice
          </Link>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <div className="card p-5">
          <p className="text-sm text-navy-500">Outstanding</p>
          <p className="mt-1 text-2xl font-bold text-navy-950">{formatNairaExact(num(summary.outstanding))}</p>
          <p className="text-xs text-navy-400">{summary.unpaid_count} unpaid invoice{summary.unpaid_count === 1 ? "" : "s"}</p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-navy-500">Overdue</p>
          <p className={cn("mt-1 text-2xl font-bold", num(summary.overdue_amount) > 0 ? "text-red-600" : "text-navy-950")}>{formatNairaExact(num(summary.overdue_amount))}</p>
          <p className="text-xs text-navy-400">{summary.overdue_count} past due date</p>
        </div>
        <div className="card flex flex-wrap items-center gap-2 p-5">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={f.key === "all" ? "/dashboard/invoices" : `/dashboard/invoices?status=${f.key}`}
              className={cn("rounded-full px-3.5 py-1.5 text-sm font-medium", filter === f.key ? "bg-electric-600 text-white" : "bg-navy-50 text-navy-600 hover:bg-navy-100")}
            >
              {f.label}
            </Link>
          ))}
        </div>
      </div>

      <TableCard>
        {rows.length === 0 ? (
          <EmptyState title="No invoices here" text="Create an invoice to bill a customer and download a professional PDF." href="/dashboard/invoices/new" cta="New invoice" />
        ) : (
          <table className="w-full">
            <thead className="border-b border-navy-100 bg-navy-50/50">
              <tr>
                <th className={th}>Invoice</th>
                <th className={th}>Customer</th>
                <th className={th}>Due</th>
                <th className={cn(th, "text-right")}>Total</th>
                <th className={cn(th, "text-right")}>Balance</th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-50">
              {rows.map((r) => {
                const st = INVOICE_STATUS[r.st] ?? INVOICE_STATUS.sent;
                const bal = r.st === "cancelled" ? 0 : num(r.total_amount) - num(r.amount_paid);
                return (
                  <tr key={r.id} className="hover:bg-navy-50/40">
                    <td className={td}>
                      <Link href={`/dashboard/invoices/${r.id}`} className="font-semibold text-electric-700 hover:underline">
                        {r.invoice_number}
                      </Link>
                      <span className="block text-xs text-navy-400">{formatDay(r.issue_day)}</span>
                    </td>
                    <td className={td}>{r.customer ?? "—"}</td>
                    <td className={td}>{r.due_day ? formatDay(r.due_day) : "—"}</td>
                    <td className={cn(td, "text-right font-medium")}>{formatNairaExact(num(r.total_amount))}</td>
                    <td className={cn(td, "text-right", bal > 0 && "font-semibold text-red-600")}>{formatNairaExact(bal)}</td>
                    <td className={td}>
                      <Badge tone={st.tone}>{st.label}</Badge>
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

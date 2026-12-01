import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, MapPin, Pencil, Phone } from "lucide-react";
import { PaymentForm } from "@/components/customers/payment-form";
import { Badge, EmptyState, TableCard, td, th } from "@/components/ui/page";
import { requireBusiness } from "@/lib/auth/context";
import { cn } from "@/lib/cn";
import { withUser } from "@/lib/db";
import { formatNaira } from "@/lib/format";
import { num, uuid } from "@/lib/validation";

export const metadata: Metadata = { title: "Customer" };

const dateFmt = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" });

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireBusiness();
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();

  const { customer, sales } = await withUser(ctx.user.id, async (db) => {
    const [c, s] = await Promise.all([
      db.query("select * from customers where id=$1 and business_id=$2", [id, ctx.business.id]),
      db.query(
        `select id, receipt_number, status, total_amount, amount_paid, sold_at
           from sales where customer_id=$1 and business_id=$2 order by sold_at desc limit 100`,
        [id, ctx.business.id],
      ),
    ]);
    return { customer: c.rows[0], sales: s.rows };
  });
  if (!customer) notFound();

  const active = sales.filter((s) => s.status !== "cancelled");
  const balance = active.reduce((sum, s) => sum + (num(s.total_amount) - num(s.amount_paid)), 0);
  const lifetime = active.reduce((sum, s) => sum + num(s.total_amount), 0);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="animate-fade-up flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-950">{customer.name}</h1>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-navy-500">
            {customer.phone && (
              <span className="flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5" />
                {customer.phone}
              </span>
            )}
            {customer.email && (
              <span className="flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5" />
                {customer.email}
              </span>
            )}
            {customer.address && (
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" />
                {customer.address}
              </span>
            )}
          </div>
          {customer.notes && <p className="mt-2 max-w-xl text-sm text-navy-500">{customer.notes}</p>}
        </div>
        <div className="flex gap-2">
          <Link href={`/dashboard/customers/${id}/edit`} className="btn-ghost">
            <Pencil className="h-4 w-4" /> Edit
          </Link>
          <Link href="/dashboard/sales/new" className="btn-primary">
            New sale
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-5">
          <p className="text-sm text-navy-500">Outstanding balance</p>
          <p className={cn("mt-2 text-2xl font-bold", balance > 0 ? "text-red-600" : "text-emerald-600")}>{formatNaira(balance)}</p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-navy-500">Lifetime purchases</p>
          <p className="mt-2 text-2xl font-bold text-navy-950">{formatNaira(lifetime)}</p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-navy-500">Number of sales</p>
          <p className="mt-2 text-2xl font-bold text-navy-950">{active.length}</p>
        </div>
      </div>

      <div className={cn("grid gap-6", active.length > 0 && "lg:grid-cols-[1fr_20rem]")}>
        <div>
          <h2 className="mb-3 font-semibold text-navy-950">Purchase history</h2>
          <TableCard>
            {sales.length === 0 ? (
              <EmptyState title="No purchases yet" text="Sales recorded for this customer will appear here." />
            ) : (
              <table className="min-w-full divide-y divide-navy-50">
                <thead className="bg-navy-50/50">
                  <tr>
                    <th className={th}>Receipt</th>
                    <th className={th}>Date</th>
                    <th className={cn(th, "text-right")}>Total</th>
                    <th className={cn(th, "text-right")}>Owing</th>
                    <th className={th}>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-50">
                  {sales.map((s) => {
                    const owing = s.status === "cancelled" ? 0 : num(s.total_amount) - num(s.amount_paid);
                    return (
                      <tr key={s.id} className="transition hover:bg-navy-50/40">
                        <td className={td}>
                          <Link href={`/dashboard/sales/${s.id}`} className="font-medium text-electric-600 hover:text-electric-700">
                            {s.receipt_number}
                          </Link>
                        </td>
                        <td className={td}>{dateFmt.format(s.sold_at)}</td>
                        <td className={cn(td, "text-right")}>{formatNaira(num(s.total_amount))}</td>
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

        {/* Stays mounted once the customer has sales, so the "payment recorded" message survives the balance reaching zero. */}
        {active.length > 0 && (
          <div className="card h-fit p-5">
            <h2 className="mb-4 font-semibold text-navy-950">Record a payment</h2>
            <PaymentForm customerId={id} balance={balance} />
          </div>
        )}
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";
import { InvoicePaymentForm } from "@/components/invoices/payment-form";
import { ActionForm } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/page";
import { cancelInvoice } from "@/lib/actions/invoices";
import { MANAGER_UP, hasRole, requireBusiness } from "@/lib/auth/context";
import { formatDay } from "@/lib/dates";
import { withUser } from "@/lib/db";
import { formatNairaExact } from "@/lib/format";
import { num, uuid } from "@/lib/validation";
import { INVOICE_STATUS } from "@/lib/invoice-status";

export const metadata: Metadata = { title: "Invoice" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireBusiness();
  if (!hasRole(ctx.role, MANAGER_UP)) redirect("/dashboard/sales");
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();

  const data = await withUser(ctx.user.id, async (db) => {
    const inv = (
      await db.query(
        `select i.*, i.issue_date::text as issue_day, i.due_date::text as due_day,
                invoice_status_now(i.status, i.total_amount, i.amount_paid, i.due_date) as st,
                c.name as c_name, c.phone as c_phone, c.email as c_email, c.address as c_address
           from invoices i left join customers c on c.id = i.customer_id and c.business_id = i.business_id
          where i.id=$1 and i.business_id=$2`,
        [id, ctx.business.id],
      )
    ).rows[0];
    if (!inv) return null;
    const [items, pays] = await Promise.all([
      db.query("select description, quantity, unit_price, line_total from invoice_items where invoice_id=$1 and business_id=$2 order by position", [id, ctx.business.id]),
      db.query("select amount, method, created_at from payments where invoice_id=$1 and business_id=$2 order by created_at", [id, ctx.business.id]),
    ]);
    return { inv, items: items.rows, pays: pays.rows };
  });
  if (!data) notFound();

  const { inv, items, pays } = data;
  const st = INVOICE_STATUS[inv.st] ?? INVOICE_STATUS.sent;
  const cancelled = inv.st === "cancelled";
  const balance = cancelled ? 0 : num(inv.total_amount) - num(inv.amount_paid);
  const dateTime = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard/invoices" className="flex items-center gap-1.5 text-sm font-medium text-navy-500 hover:text-navy-900">
          <ArrowLeft className="h-4 w-4" /> All invoices
        </Link>
        <a href={`/api/invoices/${inv.id}/pdf`} className="btn-primary">
          <Download className="h-4 w-4" /> Download PDF
        </a>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <article className="card animate-fade-up p-6">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-navy-100 pb-5">
            <div>
              <h1 className="text-2xl font-bold text-navy-950">{inv.invoice_number}</h1>
              <p className="mt-1 text-sm text-navy-500">
                Issued {formatDay(inv.issue_day)}
                {inv.due_day && <> · Due {formatDay(inv.due_day)}</>}
              </p>
            </div>
            <Badge tone={st.tone}>{st.label}</Badge>
          </header>

          <section className="py-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">Billed to</p>
            <p className="mt-1 font-semibold text-navy-950">{inv.c_name ?? "—"}</p>
            {[inv.c_address, inv.c_phone, inv.c_email].filter(Boolean).map((l: string) => (
              <p key={l} className="text-sm text-navy-500">{l}</p>
            ))}
          </section>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-navy-100 text-left text-xs uppercase tracking-wide text-navy-400">
                  <th className="pb-2 font-semibold">Description</th>
                  <th className="pb-2 text-right font-semibold">Qty</th>
                  <th className="pb-2 text-right font-semibold">Unit price</th>
                  <th className="pb-2 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-50">
                {items.map((i, idx) => (
                  <tr key={idx}>
                    <td className="py-3 pr-3 text-navy-900">{i.description}</td>
                    <td className="py-3 text-right">{i.quantity}</td>
                    <td className="py-3 text-right">{formatNairaExact(num(i.unit_price))}</td>
                    <td className="py-3 text-right font-medium text-navy-900">{formatNairaExact(num(i.line_total))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <dl className="ml-auto mt-5 max-w-xs space-y-1.5 text-sm">
            <div className="flex justify-between text-navy-500"><dt>Subtotal</dt><dd>{formatNairaExact(num(inv.subtotal))}</dd></div>
            {num(inv.tax) > 0 && <div className="flex justify-between text-navy-500"><dt>VAT</dt><dd>{formatNairaExact(num(inv.tax))}</dd></div>}
            <div className="flex justify-between text-base font-bold text-navy-950"><dt>Total</dt><dd>{formatNairaExact(num(inv.total_amount))}</dd></div>
            <div className="flex justify-between text-navy-500"><dt>Paid</dt><dd>{formatNairaExact(num(inv.amount_paid))}</dd></div>
            <div className={`flex justify-between font-semibold ${balance > 0 ? "text-red-600" : "text-emerald-600"}`}><dt>Balance due</dt><dd>{formatNairaExact(balance)}</dd></div>
          </dl>

          {inv.notes && <p className="mt-6 whitespace-pre-line border-t border-navy-100 pt-4 text-sm text-navy-500">{inv.notes}</p>}
        </article>

        <aside className="space-y-5">
          {!cancelled && (
            <div className="card p-5">
              <h2 className="mb-3 font-semibold text-navy-950">Record payment</h2>
              <InvoicePaymentForm invoiceId={inv.id} balance={balance} />
            </div>
          )}
          <div className="card p-5">
            <h2 className="mb-3 font-semibold text-navy-950">Payments</h2>
            {pays.length === 0 ? (
              <p className="text-sm text-navy-400">No payments yet.</p>
            ) : (
              <ul className="divide-y divide-navy-50 text-sm">
                {pays.map((p, i) => (
                  <li key={i} className="flex justify-between py-2">
                    <span className="text-navy-500">{dateTime.format(p.created_at)} · {p.method}</span>
                    <span className="font-medium text-navy-900">{formatNairaExact(num(p.amount))}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {!cancelled && num(inv.amount_paid) === 0 && (
            <div className="text-center">
              <ActionForm
                action={cancelInvoice}
                fields={{ id: inv.id }}
                confirmText="Cancel this invoice? It will no longer count as money owed to you."
                buttonClassName="text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-60"
              >
                Cancel this invoice
              </ActionForm>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

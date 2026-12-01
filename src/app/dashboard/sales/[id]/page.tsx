import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PrintButton } from "@/components/sales/print-button";
import { ActionForm } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/page";
import { cancelSale } from "@/lib/actions/sales";
import { MANAGER_UP, hasRole, requireBusiness } from "@/lib/auth/context";
import { withUser } from "@/lib/db";
import { formatNaira } from "@/lib/format";
import { num, uuid } from "@/lib/validation";

export const metadata: Metadata = { title: "Receipt" };

const dateTime = new Intl.DateTimeFormat("en-NG", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Lagos" });
const METHOD: Record<string, string> = { cash: "Cash", transfer: "Bank transfer", pos: "POS", card: "Card", paystack: "Paystack", other: "Other" };

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireBusiness();
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();

  const data = await withUser(ctx.user.id, async (db) => {
    const sale = (
      await db.query(
        `select s.*, c.name as customer_name, c.phone as customer_phone, u.full_name as cashier
           from sales s
           left join customers c on c.id = s.customer_id and c.business_id = s.business_id
           left join users u on u.id = s.sold_by
          where s.id = $1 and s.business_id = $2`,
        [id, ctx.business.id],
      )
    ).rows[0];
    if (!sale) return null;
    const [items, biz] = await Promise.all([
      db.query("select product_name, quantity, unit_price, line_total from sale_items where sale_id=$1 and business_id=$2 order by product_name", [id, ctx.business.id]),
      db.query("select name, phone, address from businesses where id=$1", [ctx.business.id]),
    ]);
    return { sale, items: items.rows, business: biz.rows[0] };
  });
  if (!data) notFound();

  const { sale, items, business } = data;
  const cancelled = sale.status === "cancelled";
  const balance = cancelled ? 0 : num(sale.total_amount) - num(sale.amount_paid);
  const canCancel = !cancelled && hasRole(ctx.role, MANAGER_UP);

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/dashboard/sales" className="flex items-center gap-1.5 text-sm font-medium text-navy-500 hover:text-navy-900">
          <ArrowLeft className="h-4 w-4" /> All sales
        </Link>
        <div className="flex gap-2">
          <PrintButton />
          <Link href="/dashboard/sales/new" className="btn-primary">
            New sale
          </Link>
        </div>
      </div>

      <article className="card animate-fade-up p-6 print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="border-b border-dashed border-navy-200 pb-4 text-center">
          <h1 className="text-xl font-bold text-navy-950">{business.name}</h1>
          {business.address && <p className="mt-0.5 text-xs text-navy-500">{business.address}</p>}
          {business.phone && <p className="text-xs text-navy-500">{business.phone}</p>}
          <p className="mt-3 text-sm font-semibold tracking-wide text-navy-900">RECEIPT {sale.receipt_number}</p>
          <p className="text-xs text-navy-500">{dateTime.format(sale.sold_at)}</p>
          {cancelled && (
            <p className="mt-2">
              <Badge tone="red">CANCELLED</Badge>
            </p>
          )}
        </header>

        <dl className="space-y-1 border-b border-dashed border-navy-200 py-3 text-xs text-navy-600">
          <div className="flex justify-between">
            <dt>Customer</dt>
            <dd className="font-medium text-navy-800">{sale.customer_name ?? "Walk-in"}</dd>
          </div>
          {sale.cashier && (
            <div className="flex justify-between">
              <dt>Served by</dt>
              <dd className="font-medium text-navy-800">{sale.cashier}</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt>Payment method</dt>
            <dd className="font-medium text-navy-800">{METHOD[sale.payment_method] ?? sale.payment_method}</dd>
          </div>
        </dl>

        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-navy-400">
              <th className="pb-2 font-semibold">Item</th>
              <th className="pb-2 text-right font-semibold">Qty</th>
              <th className="pb-2 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navy-50">
            {items.map((i, idx) => (
              <tr key={idx}>
                <td className="py-2 pr-2 text-navy-900">
                  {i.product_name}
                  <span className="block text-xs text-navy-400">@ {formatNaira(num(i.unit_price))}</span>
                </td>
                <td className="py-2 text-right text-navy-700">{i.quantity}</td>
                <td className="py-2 text-right font-medium text-navy-900">{formatNaira(num(i.line_total))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="mt-3 space-y-1.5 border-t border-dashed border-navy-200 pt-3 text-sm">
          <div className="flex justify-between text-navy-600">
            <dt>Subtotal</dt>
            <dd>{formatNaira(num(sale.subtotal))}</dd>
          </div>
          {num(sale.discount) > 0 && (
            <div className="flex justify-between text-navy-600">
              <dt>Discount</dt>
              <dd>-{formatNaira(num(sale.discount))}</dd>
            </div>
          )}
          <div className="flex justify-between text-base font-bold text-navy-950">
            <dt>Total</dt>
            <dd>{formatNaira(num(sale.total_amount))}</dd>
          </div>
          <div className="flex justify-between text-navy-600">
            <dt>Amount paid</dt>
            <dd>{formatNaira(num(sale.amount_paid))}</dd>
          </div>
          {balance > 0 && (
            <div className="flex justify-between font-semibold text-red-600">
              <dt>Balance due</dt>
              <dd>{formatNaira(balance)}</dd>
            </div>
          )}
        </dl>

        {sale.notes && <p className="mt-4 text-xs text-navy-500">Note: {sale.notes}</p>}
        <p className="mt-5 text-center text-xs text-navy-400">Thank you for your patronage!</p>
      </article>

      {canCancel && (
        <div className="mt-5 text-center print:hidden">
          <ActionForm
            action={cancelSale}
            fields={{ id: sale.id }}
            confirmText="Cancel this sale? The items go back into stock and the sale is removed from your figures."
            buttonClassName="text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-60"
          >
            Cancel this sale
          </ActionForm>
          <p className="mt-1 text-xs text-navy-400">Items go back into stock. Any money already received is not refunded automatically.</p>
        </div>
      )}
    </div>
  );
}

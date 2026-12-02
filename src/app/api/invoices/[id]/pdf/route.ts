import { NextResponse, type NextRequest } from "next/server";
import { MANAGER_UP, getSessionContext } from "@/lib/auth/context";
import { withUser } from "@/lib/db";
import { renderInvoicePdf } from "@/lib/pdf/invoice";
import { formatDay } from "@/lib/dates";
import { num, uuid } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getSessionContext();
  if (!ctx?.business || !ctx.role) return new NextResponse("Please sign in.", { status: 401 });
  if (!ctx.subscription.active) return new NextResponse("Your subscription has ended. Renew to download invoices.", { status: 402 });
  if (!MANAGER_UP.includes(ctx.role)) return new NextResponse("Not allowed.", { status: 403 });

  const { id } = await params;
  if (!uuid.safeParse(id).success) return new NextResponse("Invoice not found.", { status: 404 });

  const businessId = ctx.business.id;
  const data = await withUser(ctx.user.id, async (db) => {
    const inv = (
      await db.query(
        `select i.invoice_number, i.issue_date::text as issue_day, i.due_date::text as due_day, i.subtotal, i.tax, i.total_amount,
                i.amount_paid, i.notes, invoice_status_now(i.status, i.total_amount, i.amount_paid, i.due_date) as status,
                c.name as c_name, c.phone as c_phone, c.email as c_email, c.address as c_address
           from invoices i left join customers c on c.id = i.customer_id and c.business_id = i.business_id
          where i.id=$1 and i.business_id=$2`,
        [id, businessId],
      )
    ).rows[0];
    if (!inv) return null;
    const [items, biz] = await Promise.all([
      db.query("select description, quantity, unit_price, line_total from invoice_items where invoice_id=$1 and business_id=$2 order by position", [id, businessId]),
      db.query("select name, phone, email, address from businesses where id=$1", [businessId]),
    ]);
    return { inv, items: items.rows, biz: biz.rows[0] };
  });
  if (!data) return new NextResponse("Invoice not found.", { status: 404 });

  const { inv, items, biz } = data;
  const pdf = await renderInvoicePdf({
    business: { name: biz.name, phone: biz.phone, email: biz.email, address: biz.address },
    customer: inv.c_name ? { name: inv.c_name, phone: inv.c_phone, email: inv.c_email, address: inv.c_address } : null,
    invoice: {
      number: inv.invoice_number,
      status: inv.status,
      issueDate: formatDay(inv.issue_day),
      dueDate: inv.due_day ? formatDay(inv.due_day) : null,
      subtotal: num(inv.subtotal),
      tax: num(inv.tax),
      total: num(inv.total_amount),
      paid: num(inv.amount_paid),
      notes: inv.notes,
    },
    items: items.map((r) => ({ description: r.description, quantity: num(r.quantity), unitPrice: num(r.unit_price), lineTotal: num(r.line_total) })),
  });

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${String(inv.invoice_number).replace(/[^A-Za-z0-9_-]/g, "_")}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}

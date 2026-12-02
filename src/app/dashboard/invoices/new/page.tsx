import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { InvoiceForm } from "@/components/invoices/invoice-form";
import { PageHeader } from "@/components/ui/page";
import { MANAGER_UP, hasRole, requireBusiness } from "@/lib/auth/context";
import { addDays, lagosToday } from "@/lib/dates";
import { withUser } from "@/lib/db";

export const metadata: Metadata = { title: "New invoice" };

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  const ctx = await requireBusiness();
  if (!hasRole(ctx.role, MANAGER_UP)) redirect("/dashboard/sales");
  const { customer } = await searchParams;

  const { rows } = await withUser(ctx.user.id, (db) =>
    db.query("select id, name from customers where business_id=$1 order by name limit 1000", [ctx.business.id]),
  );
  const today = lagosToday();

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="New invoice" subtitle="Bill a customer. Totals and the invoice number are set when you save." />
      <InvoiceForm
        customers={rows}
        today={today}
        defaultDue={addDays(today, 14)}
        initialCustomerId={customer && rows.some((r) => r.id === customer) ? customer : undefined}
      />
    </div>
  );
}

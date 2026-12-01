import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CustomerForm } from "@/components/customers/customer-form";
import { PageHeader } from "@/components/ui/page";
import { requireBusiness } from "@/lib/auth/context";
import { withUser } from "@/lib/db";
import { uuid } from "@/lib/validation";

export const metadata: Metadata = { title: "Edit customer" };

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireBusiness();
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();

  const { rows } = await withUser(ctx.user.id, (db) =>
    db.query("select id, name, phone, email, address, notes from customers where id=$1 and business_id=$2", [id, ctx.business.id]),
  );
  if (!rows[0]) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Edit customer" subtitle={rows[0].name} />
      <CustomerForm customer={rows[0]} />
    </div>
  );
}

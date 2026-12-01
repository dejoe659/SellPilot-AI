import type { Metadata } from "next";
import { CustomerForm } from "@/components/customers/customer-form";
import { PageHeader } from "@/components/ui/page";
import { requireBusiness } from "@/lib/auth/context";

export const metadata: Metadata = { title: "Add customer" };

export default async function NewCustomerPage() {
  await requireBusiness();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Add customer" subtitle="Save their details to track purchases and balances." />
      <CustomerForm />
    </div>
  );
}

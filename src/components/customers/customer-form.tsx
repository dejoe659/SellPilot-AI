"use client";

import Link from "next/link";
import { saveCustomer } from "@/lib/actions/customers";
import { Banner, Field, SubmitButton, TextareaField } from "@/components/ui/form";
import { useServerForm } from "@/components/ui/use-server-form";

export type CustomerFormValues = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
};

export function CustomerForm({ customer }: { customer?: CustomerFormValues }) {
  const { state, onSubmit, busy } = useServerForm(saveCustomer);
  return (
    <form onSubmit={onSubmit} className="card animate-fade-up space-y-5 p-5 sm:p-6" noValidate>
      <Banner state={state} />
      {customer && <input type="hidden" name="id" value={customer.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Full name" name="name" placeholder="e.g. Mama Tunde" defaultValue={customer?.name} state={state} autoComplete="off" />
        </div>
        <Field label="Phone" name="phone" type="tel" placeholder="08012345678" defaultValue={customer?.phone} state={state} required={false} autoComplete="off" />
        <Field label="Email" name="email" type="email" placeholder="Optional" defaultValue={customer?.email} state={state} required={false} autoComplete="off" />
        <div className="sm:col-span-2">
          <Field label="Address" name="address" placeholder="Optional" defaultValue={customer?.address} state={state} required={false} autoComplete="off" />
        </div>
        <div className="sm:col-span-2">
          <TextareaField label="Notes" name="notes" defaultValue={customer?.notes} state={state} placeholder="Anything worth remembering about this customer" />
        </div>
      </div>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link href={customer ? `/dashboard/customers/${customer.id}` : "/dashboard/customers"} className="btn-ghost">
          Cancel
        </Link>
        <SubmitButton disabled={busy} className="sm:w-auto sm:px-6">{customer ? "Save changes" : "Add customer"}</SubmitButton>
      </div>
    </form>
  );
}

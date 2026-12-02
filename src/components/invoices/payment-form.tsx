"use client";

import { useEffect, useRef } from "react";
import { recordInvoicePayment } from "@/lib/actions/invoices";
import { Banner, Field, SelectField, SubmitButton } from "@/components/ui/form";
import { useServerForm } from "@/components/ui/use-server-form";
import { formatNairaExact } from "@/lib/format";

const METHODS = [
  { value: "transfer", label: "Bank transfer" },
  { value: "cash", label: "Cash" },
  { value: "pos", label: "POS" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
];

export function InvoicePaymentForm({ invoiceId, balance }: { invoiceId: string; balance: number }) {
  const { state, onSubmit, busy } = useServerForm(recordInvoicePayment);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-4" noValidate>
      <Banner state={state} />
      {balance > 0 ? (
        <>
          <input type="hidden" name="invoiceId" value={invoiceId} />
          <Field label="Amount received (₦)" name="amount" inputMode="decimal" placeholder={`Up to ${formatNairaExact(balance)}`} state={state} />
          <SelectField label="Method" name="method" state={state} defaultValue="transfer" options={METHODS} required />
          <SubmitButton disabled={busy} className="w-full">Record payment</SubmitButton>
        </>
      ) : (
        !state.success && <p className="text-sm text-navy-500">This invoice is fully paid.</p>
      )}
    </form>
  );
}

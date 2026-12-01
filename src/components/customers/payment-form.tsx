"use client";

import { useEffect, useRef } from "react";
import { recordPayment } from "@/lib/actions/customers";
import { Banner, Field, SelectField, SubmitButton } from "@/components/ui/form";
import { formatNaira } from "@/lib/format";
import { useServerForm } from "@/components/ui/use-server-form";

const METHODS = [
  { value: "cash", label: "Cash" },
  { value: "transfer", label: "Bank transfer" },
  { value: "pos", label: "POS" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
];

export function PaymentForm({ customerId, balance }: { customerId: string; balance: number }) {
  const { state, onSubmit, busy } = useServerForm(recordPayment);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state]);

  const settled = balance <= 0;

  if (settled && !state.success) {
    return <p className="text-sm text-navy-500">This customer has no outstanding balance.</p>;
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-4" noValidate>
      <Banner state={state} />
      {settled ? (
        <p className="text-sm text-navy-500">This customer has no outstanding balance.</p>
      ) : (
        <>
          <input type="hidden" name="customerId" value={customerId} />
          <Field label="Amount received (₦)" name="amount" inputMode="decimal" placeholder={`Up to ${formatNaira(balance)}`} state={state} />
          <SelectField label="Method" name="method" state={state} defaultValue="cash" options={METHODS} required />
          <SubmitButton disabled={busy}>Record payment</SubmitButton>
          <p className="text-xs text-navy-400">Payments clear the oldest unpaid sales first.</p>
        </>
      )}
    </form>
  );
}

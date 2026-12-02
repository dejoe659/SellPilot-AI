"use client";

import Link from "next/link";
import { saveExpense } from "@/lib/actions/expenses";
import { Banner, Field, SelectField, SubmitButton, TextareaField } from "@/components/ui/form";
import { useServerForm } from "@/components/ui/use-server-form";

export const EXPENSE_CATEGORIES = [
  "Rent",
  "Salaries & wages",
  "Transport & logistics",
  "Electricity & fuel",
  "Data & airtime",
  "Marketing & ads",
  "Stock purchase",
  "Packaging",
  "Repairs & maintenance",
  "Taxes & fees",
  "Other",
];

const METHODS = [
  { value: "cash", label: "Cash" },
  { value: "transfer", label: "Bank transfer" },
  { value: "pos", label: "POS" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
];

export type ExpenseFormValues = {
  id: string;
  category: string;
  description: string | null;
  amount: number;
  date: string;
  method: string;
};

export function ExpenseForm({
  expense,
  today,
  knownCategories,
}: {
  expense?: ExpenseFormValues;
  today: string;
  knownCategories: string[];
}) {
  const { state, onSubmit, busy } = useServerForm(saveExpense);
  const suggestions = Array.from(new Set([...knownCategories, ...EXPENSE_CATEGORIES]));

  return (
    <form onSubmit={onSubmit} className="card animate-fade-up space-y-5 p-5 sm:p-6" noValidate>
      <Banner state={state} />
      {expense && <input type="hidden" name="id" value={expense.id} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Field label="Category" name="category" list="expense-categories" maxLength={60} placeholder="e.g. Transport" defaultValue={expense?.category} state={state} autoComplete="off" hint="Pick a suggestion or type your own." />
          <datalist id="expense-categories">
            {suggestions.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <Field label="Amount (₦)" name="amount" inputMode="decimal" placeholder="0" defaultValue={expense?.amount} state={state} />
        <Field label="Date" name="date" type="date" max={today} defaultValue={expense?.date ?? today} state={state} />
        <SelectField label="Paid by" name="method" state={state} defaultValue={expense?.method ?? "cash"} options={METHODS} required />
        <div className="sm:col-span-2">
          <TextareaField label="Note" name="description" defaultValue={expense?.description} state={state} placeholder="What was this for? (optional)" />
        </div>
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link href="/dashboard/expenses" className="btn-ghost">
          Cancel
        </Link>
        <SubmitButton disabled={busy} className="sm:w-auto sm:px-6">
          {expense ? "Save changes" : "Record expense"}
        </SubmitButton>
      </div>
    </form>
  );
}

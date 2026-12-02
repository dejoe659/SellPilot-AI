"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { createInvoice } from "@/lib/actions/invoices";
import { Banner, SubmitButton } from "@/components/ui/form";
import { useServerForm } from "@/components/ui/use-server-form";
import { formatNairaExact } from "@/lib/format";

type Line = { key: number; description: string; quantity: string; unitPrice: string };

const parse = (v: string) => Number(v.replace(/,/g, "")) || 0;
const round = (n: number) => Math.round(n * 100) / 100;

/** Totals shown here are a preview; create_invoice recalculates them in the database. */
export function InvoiceForm({ customers, today, defaultDue, initialCustomerId }: { customers: { id: string; name: string }[]; today: string; defaultDue: string; initialCustomerId?: string }) {
  const { state, onSubmit, busy } = useServerForm(createInvoice);
  const [lines, setLines] = useState<Line[]>([{ key: 1, description: "", quantity: "1", unitPrice: "" }]);
  const [nextKey, setNextKey] = useState(2);
  const [vat, setVat] = useState("0");

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const subtotal = round(lines.reduce((s, l) => s + round(parse(l.quantity) * parse(l.unitPrice)), 0));
  const tax = round((subtotal * Number(vat)) / 100);
  const items = JSON.stringify(lines.map((l) => ({ description: l.description, quantity: parse(l.quantity), unitPrice: parse(l.unitPrice) })));
  const fe = state.fieldErrors ?? {};

  return (
    <form onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-[1fr_22rem]" noValidate>
      <input type="hidden" name="items" value={items} />

      <div className="space-y-4">
        <div className="card space-y-4 p-5">
          <h2 className="font-semibold text-navy-950">Line items</h2>
          <ul className="space-y-3">
            {lines.map((l, idx) => (
              <li key={l.key} className="grid grid-cols-[1fr_5rem_7.5rem_auto] items-start gap-2 max-sm:grid-cols-2">
                <input
                  value={l.description}
                  onChange={(e) => update(l.key, { description: e.target.value })}
                  placeholder="Description"
                  maxLength={200}
                  aria-label={`Description, line ${idx + 1}`}
                  className="input max-sm:col-span-2"
                />
                <input value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} inputMode="numeric" placeholder="Qty" aria-label={`Quantity, line ${idx + 1}`} className="input" />
                <input value={l.unitPrice} onChange={(e) => update(l.key, { unitPrice: e.target.value })} inputMode="decimal" placeholder="Unit price" aria-label={`Unit price, line ${idx + 1}`} className="input" />
                <button
                  type="button"
                  disabled={lines.length === 1}
                  onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                  className="rounded-lg p-2.5 text-navy-300 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                  aria-label={`Remove line ${idx + 1}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={lines.length >= 100}
            onClick={() => {
              setLines((ls) => [...ls, { key: nextKey, description: "", quantity: "1", unitPrice: "" }]);
              setNextKey((k) => k + 1);
            }}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-electric-600 hover:text-electric-700"
          >
            <Plus className="h-4 w-4" /> Add line
          </button>
        </div>

        <div className="card p-5">
          <label htmlFor="notes" className="label">
            Notes (shown on the invoice)
          </label>
          <textarea id="notes" name="notes" rows={3} maxLength={500} placeholder="Bank details, payment terms, thank-you note…" className="input" />
        </div>
      </div>

      <aside className="card h-fit space-y-4 p-5 lg:sticky lg:top-20">
        <h2 className="font-semibold text-navy-950">Invoice details</h2>
        <Banner state={state.fieldErrors ? { error: Object.values(state.fieldErrors).flat()[0] } : state} />

        <div>
          <label htmlFor="customerId" className="label">
            Customer
          </label>
          <select id="customerId" name="customerId" defaultValue={initialCustomerId ?? ""} className="input" aria-invalid={!!fe.customerId}>
            <option value="">Choose a customer…</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {customers.length === 0 && <p className="mt-1 text-xs text-amber-700">Add a customer first (Customers → Add customer).</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="issueDate" className="label">
              Issue date
            </label>
            <input id="issueDate" name="issueDate" type="date" defaultValue={today} className="input" />
          </div>
          <div>
            <label htmlFor="dueDate" className="label">
              Due date
            </label>
            <input id="dueDate" name="dueDate" type="date" defaultValue={defaultDue} className="input" />
          </div>
        </div>

        <div>
          <label htmlFor="taxPercent" className="label">
            VAT
          </label>
          <select id="taxPercent" name="taxPercent" value={vat} onChange={(e) => setVat(e.target.value)} className="input">
            <option value="0">No VAT</option>
            <option value="7.5">7.5% VAT</option>
          </select>
        </div>

        <dl className="space-y-2 border-t border-navy-100 pt-4 text-sm">
          <div className="flex justify-between text-navy-500">
            <dt>Subtotal</dt>
            <dd>{formatNairaExact(subtotal)}</dd>
          </div>
          {tax > 0 && (
            <div className="flex justify-between text-navy-500">
              <dt>VAT ({vat}%)</dt>
              <dd>{formatNairaExact(tax)}</dd>
            </div>
          )}
          <div className="flex justify-between text-lg font-bold text-navy-950">
            <dt>Total</dt>
            <dd>{formatNairaExact(round(subtotal + tax))}</dd>
          </div>
        </dl>

        <SubmitButton disabled={busy} className="w-full py-3">Create invoice</SubmitButton>
      </aside>
    </form>
  );
}

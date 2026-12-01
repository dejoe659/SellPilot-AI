"use client";

import { useMemo, useState } from "react";
import { Minus, Plus, Search, Trash2 } from "lucide-react";
import { createSale } from "@/lib/actions/sales";
import { Banner, SubmitButton } from "@/components/ui/form";
import { useServerForm } from "@/components/ui/use-server-form";
import { formatNaira } from "@/lib/format";

export type SaleProduct = { id: string; name: string; sku: string | null; price: number; stock: number; unit: string };
export type SaleCustomer = { id: string; name: string };

const METHODS = [
  { value: "cash", label: "Cash" },
  { value: "transfer", label: "Bank transfer" },
  { value: "pos", label: "POS" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
];

/** Live totals here are a convenience preview; the database recalculates everything on save. */
export function SaleForm({ products, customers }: { products: SaleProduct[]; customers: SaleCustomer[] }) {
  const { state, onSubmit, busy } = useServerForm(createSale);
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [discount, setDiscount] = useState("");
  const [paid, setPaid] = useState("");
  const [customerId, setCustomerId] = useState("");

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? products.filter((p) => p.name.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q)) : products;
    return list.slice(0, 8);
  }, [products, query]);

  const lines = Object.entries(cart)
    .map(([id, qty]) => ({ product: byId.get(id)!, qty }))
    .filter((l) => l.product);

  const subtotal = lines.reduce((sum, l) => sum + l.product.price * l.qty, 0);
  const discountNum = Math.min(Math.max(Number(discount.replace(/,/g, "")) || 0, 0), subtotal);
  const total = subtotal - discountNum;
  const paidNum = paid.trim() === "" ? total : Math.min(Math.max(Number(paid.replace(/,/g, "")) || 0, 0), total);
  const balance = total - paidNum;

  const setQty = (id: string, qty: number) => {
    const max = byId.get(id)?.stock ?? 0;
    setCart((c) => {
      const next = { ...c };
      const clamped = Math.min(Math.max(Math.floor(qty) || 0, 0), max);
      if (clamped <= 0) delete next[id];
      else next[id] = clamped;
      return next;
    });
  };

  const items = JSON.stringify(lines.map((l) => ({ productId: l.product.id, quantity: l.qty })));

  return (
    <form onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-[1fr_24rem]" noValidate>
      <input type="hidden" name="items" value={items} />

      <div className="space-y-4">
        <div className="card p-5">
          <label htmlFor="product-search" className="label">
            Add products
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-300" />
            <input
              id="product-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
              placeholder="Search by name or SKU"
              className="input pl-10"
              autoComplete="off"
            />
          </div>

          {products.length === 0 ? (
            <p className="mt-4 text-sm text-navy-500">No products in stock. Add products or restock in Inventory first.</p>
          ) : matches.length === 0 ? (
            <p className="mt-4 text-sm text-navy-400">No products match &ldquo;{query}&rdquo;.</p>
          ) : (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {matches.map((p) => {
                const inCart = cart[p.id] ?? 0;
                const atMax = inCart >= p.stock;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      disabled={atMax}
                      onClick={() => setQty(p.id, inCart + 1)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-navy-100 p-3 text-left transition hover:border-electric-400 hover:bg-electric-50/40 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-navy-900">{p.name}</span>
                        <span className="text-xs text-navy-400">
                          {p.stock} {p.unit} left
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold text-navy-900">{formatNaira(p.price)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="card p-5">
          <h2 className="font-semibold text-navy-950">Items in this sale</h2>
          {lines.length === 0 ? (
            <p className="mt-4 text-sm text-navy-400">Nothing added yet. Tap a product above.</p>
          ) : (
            <ul className="mt-3 divide-y divide-navy-50">
              {lines.map(({ product: p, qty }) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="truncate text-sm font-medium text-navy-900">{p.name}</p>
                    <p className="text-xs text-navy-400">{formatNaira(p.price)} each</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => setQty(p.id, qty - 1)} className="rounded-lg border border-navy-100 p-1.5 text-navy-600 hover:bg-navy-50" aria-label={`Decrease ${p.name}`}>
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      value={qty}
                      onChange={(e) => setQty(p.id, Number(e.target.value))}
                      inputMode="numeric"
                      className="w-14 rounded-lg border border-navy-100 py-1.5 text-center text-sm focus:border-electric-500 focus:outline-none focus:ring-2 focus:ring-electric-100"
                      aria-label={`Quantity of ${p.name}`}
                    />
                    <button type="button" onClick={() => setQty(p.id, qty + 1)} disabled={qty >= p.stock} className="rounded-lg border border-navy-100 p-1.5 text-navy-600 hover:bg-navy-50 disabled:opacity-40" aria-label={`Increase ${p.name}`}>
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="w-24 text-right text-sm font-semibold text-navy-900">{formatNaira(p.price * qty)}</p>
                  <button type="button" onClick={() => setQty(p.id, 0)} className="rounded-lg p-1.5 text-navy-300 hover:bg-red-50 hover:text-red-600" aria-label={`Remove ${p.name}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <aside className="card h-fit space-y-4 p-5 lg:sticky lg:top-20">
        <h2 className="font-semibold text-navy-950">Payment</h2>
        <Banner state={state.fieldErrors ? { error: Object.values(state.fieldErrors).flat()[0] } : state} />

        <div>
          <label htmlFor="customerId" className="label">
            Customer
          </label>
          <select id="customerId" name="customerId" value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="input">
            <option value="">Walk-in customer</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="discount" className="label">
              Discount (₦)
            </label>
            <input id="discount" name="discount" value={discount} onChange={(e) => setDiscount(e.target.value)} inputMode="decimal" placeholder="0" className="input" />
          </div>
          <div>
            <label htmlFor="method" className="label">
              Method
            </label>
            <select id="method" name="method" defaultValue="cash" className="input">
              {METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="amountPaid" className="label">
            Amount paid now (₦)
          </label>
          <input id="amountPaid" name="amountPaid" value={paid} onChange={(e) => setPaid(e.target.value)} inputMode="decimal" placeholder={`${total} (full payment)`} className="input" />
          <p className="mt-1 text-xs text-navy-400">Leave blank if fully paid. Part-payments need a customer selected.</p>
        </div>

        <div>
          <label htmlFor="notes" className="label">
            Note
          </label>
          <input id="notes" name="notes" maxLength={300} placeholder="Optional" className="input" />
        </div>

        <dl className="space-y-2 border-t border-navy-100 pt-4 text-sm">
          <div className="flex justify-between text-navy-500">
            <dt>Subtotal</dt>
            <dd>{formatNaira(subtotal)}</dd>
          </div>
          {discountNum > 0 && (
            <div className="flex justify-between text-navy-500">
              <dt>Discount</dt>
              <dd>-{formatNaira(discountNum)}</dd>
            </div>
          )}
          <div className="flex justify-between text-lg font-bold text-navy-950">
            <dt>Total</dt>
            <dd>{formatNaira(total)}</dd>
          </div>
          {balance > 0 && (
            <div className="flex justify-between font-medium text-red-600">
              <dt>Balance owed</dt>
              <dd>{formatNaira(balance)}</dd>
            </div>
          )}
        </dl>

        <SubmitButton disabled={busy || lines.length === 0} className="w-full py-3">Complete sale</SubmitButton>
        {balance > 0 && !customerId && <p className="text-xs font-medium text-amber-700">Select a customer to record a balance owed.</p>}
      </aside>
    </form>
  );
}

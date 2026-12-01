"use client";

import Link from "next/link";
import { saveProduct } from "@/lib/actions/inventory";
import { Banner, Field, SelectField, SubmitButton, TextareaField } from "@/components/ui/form";
import { useServerForm } from "@/components/ui/use-server-form";

export type ProductFormValues = {
  id: string;
  name: string;
  sku: string | null;
  category_id: string | null;
  cost_price: number;
  selling_price: number;
  stock_quantity: number;
  low_stock_threshold: number;
  unit: string;
  description: string | null;
};

export function ProductForm({
  product,
  categories,
}: {
  product?: ProductFormValues;
  categories: { id: string; name: string }[];
}) {
  const { state, onSubmit, busy } = useServerForm(saveProduct);

  return (
    <form onSubmit={onSubmit} className="card animate-fade-up space-y-5 p-5 sm:p-6" noValidate>
      <Banner state={state} />
      {product && <input type="hidden" name="id" value={product.id} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Product name" name="name" placeholder="e.g. Ankara fabric (6 yards)" defaultValue={product?.name} state={state} />
        </div>
        <Field label="SKU / code" name="sku" placeholder="Optional" defaultValue={product?.sku} state={state} required={false} />
        <SelectField
          label="Category"
          name="categoryId"
          state={state}
          defaultValue={product?.category_id}
          options={[{ value: "", label: "No category" }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
        />
        <Field label="Cost price (₦)" name="costPrice" inputMode="decimal" placeholder="0" defaultValue={product?.cost_price ?? 0} state={state} hint="What you pay for one unit." />
        <Field label="Selling price (₦)" name="sellingPrice" inputMode="decimal" placeholder="0" defaultValue={product?.selling_price} state={state} />
        <Field label="Stock quantity" name="stock" inputMode="numeric" placeholder="0" defaultValue={product?.stock_quantity ?? 0} state={state} />
        <Field label="Low-stock alert at" name="lowStock" inputMode="numeric" defaultValue={product?.low_stock_threshold ?? 5} state={state} hint="You'll be alerted at or below this level." />
        <Field label="Unit" name="unit" placeholder="piece, bag, carton..." defaultValue={product?.unit ?? "piece"} state={state} />
        <div className="sm:col-span-2">
          <TextareaField label="Description" name="description" defaultValue={product?.description} state={state} placeholder="Optional notes" />
        </div>
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link href="/dashboard/inventory" className="btn-ghost">
          Cancel
        </Link>
        <SubmitButton disabled={busy} className="sm:w-auto sm:px-6">{product ? "Save changes" : "Add product"}</SubmitButton>
      </div>
    </form>
  );
}

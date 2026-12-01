"use server";

import { z } from "zod";
import { getActionContext } from "@/lib/auth/context";
import { userFacingDbMessage, withUser } from "@/lib/db";
import { optionalText, optionalUuid, uuid } from "@/lib/validation";
import type { FormState } from "@/lib/actions/auth";

const amount = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : Number(v.replace(/,/g, ""))))
  .pipe(z.number({ invalid_type_error: "Enter a valid amount" }).min(0, "Cannot be negative").max(1_000_000_000).nullable());

const saleSchema = z.object({
  items: z
    .string()
    .transform((v, ctx) => {
      try {
        return JSON.parse(v) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Invalid items" });
        return z.NEVER;
      }
    })
    .pipe(
      z
        .array(z.object({ productId: uuid, quantity: z.number().int().min(1).max(100_000) }))
        .min(1, "Add at least one product")
        .max(100, "A sale can have at most 100 different products"),
    ),
  customerId: optionalUuid,
  discount: amount,
  amountPaid: amount,
  method: z.enum(["cash", "transfer", "pos", "card", "other"]),
  notes: optionalText(300),
});

/**
 * The browser sends ONLY product ids and quantities. Prices, costs, totals, the receipt
 * number and stock changes are all calculated inside the database (create_sale).
 */
export async function createSale(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getActionContext();
  if (!ctx) return { redirectTo: "/login" };
  const parsed = saleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const flat = parsed.error.flatten().fieldErrors;
    return flat.items ? { error: flat.items[0] } : { fieldErrors: flat };
  }
  const s = parsed.data;

  let saleId: string;
  try {
    const { rows } = await withUser(ctx.user.id, (db) =>
      db.query("select create_sale($1,$2,$3::jsonb,$4,$5,$6,$7) as result", [
        ctx.business.id,
        s.customerId,
        JSON.stringify(s.items.map((i) => ({ product_id: i.productId, quantity: i.quantity }))),
        s.discount ?? 0,
        s.amountPaid,
        s.method,
        s.notes,
      ]),
    );
    saleId = rows[0].result.id;
  } catch (error) {
    console.error("createSale failed", error);
    return { error: userFacingDbMessage(error, "We couldn't record the sale. Please try again.") };
  }

  return { redirectTo: `/dashboard/sales/${saleId}` };
}

export async function cancelSale(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getActionContext();
  if (!ctx) return { redirectTo: "/login" };
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return { error: "Sale not found." };

  try {
    await withUser(ctx.user.id, (db) => db.query("select cancel_sale($1)", [id.data]));
  } catch (error) {
    console.error("cancelSale failed", error);
    return { error: userFacingDbMessage(error, "We couldn't cancel this sale. Please try again.") };
  }
  return { refresh: true };
}

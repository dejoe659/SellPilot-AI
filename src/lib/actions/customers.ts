"use server";

import { z } from "zod";
import { getActionContext } from "@/lib/auth/context";
import { userFacingDbMessage, withUser } from "@/lib/db";
import { formatNaira } from "@/lib/format";
import { money, nigerianPhone, optionalText, optionalUuid, uuid } from "@/lib/validation";
import type { FormState } from "@/lib/actions/auth";

const customerSchema = z.object({
  id: optionalUuid,
  name: z.string().trim().min(1, "Enter the customer's name").max(160),
  phone: nigerianPhone,
  email: z
    .string()
    .trim()
    .max(254)
    .optional()
    .transform((v) => (v ? v.toLowerCase() : null))
    .pipe(z.string().email("Enter a valid email address").nullable()),
  address: optionalText(240),
  notes: optionalText(500),
});

export async function saveCustomer(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getActionContext();
  if (!ctx) return { redirectTo: "/login" };

  const parsed = customerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const c = parsed.data;

  let customerId = c.id;
  try {
    await withUser(ctx.user.id, async (db) => {
      if (c.id) {
        const res = await db.query(
          "update customers set name=$3, phone=$4, email=$5, address=$6, notes=$7 where id=$1 and business_id=$2",
          [c.id, ctx.business.id, c.name, c.phone, c.email, c.address, c.notes],
        );
        if (res.rowCount === 0) throw new Error("Customer not found");
      } else {
        const res = await db.query(
          "insert into customers (business_id, name, phone, email, address, notes) values ($1,$2,$3,$4,$5,$6) returning id",
          [ctx.business.id, c.name, c.phone, c.email, c.address, c.notes],
        );
        customerId = res.rows[0].id;
      }
    });
  } catch (error) {
    console.error("saveCustomer failed", error);
    return { error: userFacingDbMessage(error, "We couldn't save the customer. Please try again.") };
  }

  return { redirectTo: `/dashboard/customers/${customerId}` };
}

export async function recordPayment(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getActionContext();
  if (!ctx) return { redirectTo: "/login" };

  const parsed = z
    .object({
      customerId: uuid,
      amount: money("the amount"),
      method: z.enum(["cash", "transfer", "pos", "card", "other"]),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  if (parsed.data.amount <= 0) return { fieldErrors: { amount: ["Enter an amount greater than zero"] } };

  try {
    await withUser(ctx.user.id, (db) =>
      db.query("select record_customer_payment($1,$2,$3,$4)", [
        ctx.business.id,
        parsed.data.customerId,
        parsed.data.amount,
        parsed.data.method,
      ]),
    );
  } catch (error) {
    console.error("recordPayment failed", error);
    return { error: userFacingDbMessage(error, "We couldn't record the payment. Please try again.") };
  }

  return { success: `Payment of ${formatNaira(parsed.data.amount)} recorded.`, refresh: true };
}

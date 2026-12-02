"use server";

import { z } from "zod";
import { MANAGER_UP, getActionContext, hasRole } from "@/lib/auth/context";
import { isValidDate } from "@/lib/dates";
import { userFacingDbMessage, withUser } from "@/lib/db";
import { money, optionalText, uuid } from "@/lib/validation";
import type { FormState } from "@/lib/actions/auth";

const itemSchema = z.object({
  description: z.string().trim().min(1, "Every line needs a description").max(200, "Descriptions can be at most 200 characters"),
  quantity: z.number().int("Quantity must be a whole number").positive("Quantity must be more than 0").max(1_000_000),
  unitPrice: z.number().min(0, "Price cannot be negative").max(1_000_000_000),
});

const invoiceSchema = z.object({
  customerId: z.string().uuid("Choose a customer"),
  issueDate: z.string().refine(isValidDate, "Enter a valid issue date"),
  dueDate: z.string().refine(isValidDate, "Enter a valid due date"),
  taxPercent: z.enum(["0", "7.5"]),
  notes: optionalText(500),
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
    .pipe(z.array(itemSchema).min(1, "Add at least one line item").max(100, "An invoice can have at most 100 lines")),
});

/** The browser sends descriptions, quantities and unit prices only; totals and the number are set by the database. */
export async function createInvoice(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getActionContext();
  if (!ctx) return { redirectTo: "/login" };
  if (!hasRole(ctx.role, MANAGER_UP)) return { error: "Only owners, admins and managers can create invoices." };

  const parsed = invoiceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const flat = parsed.error.flatten().fieldErrors;
    return flat.items ? { error: flat.items[0] } : { fieldErrors: flat };
  }
  const v = parsed.data;
  if (v.dueDate < v.issueDate) return { fieldErrors: { dueDate: ["Due date cannot be before the issue date"] } };

  try {
    const { rows } = await withUser(ctx.user.id, (db) =>
      db.query("select create_invoice($1,$2,$3,$4,$5::jsonb,$6,$7) as result", [
        ctx.business.id,
        v.customerId,
        v.issueDate,
        v.dueDate,
        JSON.stringify(v.items.map((i) => ({ description: i.description, quantity: i.quantity, unit_price: i.unitPrice }))),
        Number(v.taxPercent),
        v.notes,
      ]),
    );
    return { redirectTo: `/dashboard/invoices/${rows[0].result.id}` };
  } catch (error) {
    console.error("createInvoice failed", error);
    return { error: userFacingDbMessage(error, "We couldn't create the invoice. Please try again.") };
  }
}

const paymentSchema = z.object({
  invoiceId: uuid,
  amount: money("the amount received").pipe(z.number().positive("Enter an amount above 0")),
  method: z.enum(["cash", "transfer", "pos", "card", "other"]),
});

export async function recordInvoicePayment(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getActionContext();
  if (!ctx) return { redirectTo: "/login" };
  if (!hasRole(ctx.role, MANAGER_UP)) return { error: "Only owners, admins and managers can record invoice payments." };

  const parsed = paymentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  try {
    await withUser(ctx.user.id, (db) =>
      db.query("select record_invoice_payment($1,$2,$3)", [parsed.data.invoiceId, parsed.data.amount, parsed.data.method]),
    );
  } catch (error) {
    console.error("recordInvoicePayment failed", error);
    return { error: userFacingDbMessage(error, "We couldn't record the payment. Please try again.") };
  }
  return { success: "Payment recorded.", refresh: true };
}

export async function cancelInvoice(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getActionContext();
  if (!ctx) return { redirectTo: "/login" };
  if (!hasRole(ctx.role, MANAGER_UP)) return { error: "Only owners, admins and managers can cancel invoices." };
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return { error: "Invoice not found." };

  try {
    await withUser(ctx.user.id, (db) => db.query("select cancel_invoice($1)", [id.data]));
  } catch (error) {
    console.error("cancelInvoice failed", error);
    return { error: userFacingDbMessage(error, "We couldn't cancel this invoice. Please try again.") };
  }
  return { refresh: true };
}

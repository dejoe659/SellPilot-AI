"use server";

import { z } from "zod";
import { MANAGER_UP, getActionContext } from "@/lib/auth/context";
import { userFacingDbMessage, withUser } from "@/lib/db";
import { isValidDate, lagosToday } from "@/lib/dates";
import { money, optionalText, optionalUuid, uuid } from "@/lib/validation";
import type { FormState } from "@/lib/actions/auth";

const expenseSchema = z.object({
  id: optionalUuid,
  category: z
    .string()
    .trim()
    .min(1, "Enter a category")
    .max(60, "Use at most 60 characters")
    .transform((v) => v.replace(/\s+/g, " ")),
  amount: money("the amount").refine((n) => n > 0, "Enter an amount greater than zero"),
  date: z
    .string()
    .refine(isValidDate, "Enter a valid date")
    .refine((d) => d <= lagosToday(), "The date cannot be in the future"),
  method: z.enum(["cash", "transfer", "pos", "card", "other"]),
  description: optionalText(300),
});

export async function saveExpense(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getActionContext();
  if (!ctx) return { redirectTo: "/login" };
  if (!MANAGER_UP.includes(ctx.role)) return { error: "Only managers and above can record expenses." };

  const parsed = expenseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const e = parsed.data;

  try {
    await withUser(ctx.user.id, async (db) => {
      if (e.id) {
        const res = await db.query(
          `update expenses set category=$3, description=$4, amount=$5, expense_date=$6, payment_method=$7
            where id=$1 and business_id=$2`,
          [e.id, ctx.business.id, e.category, e.description, e.amount, e.date, e.method],
        );
        if (res.rowCount === 0) throw new Error("Expense not found");
      } else {
        await db.query(
          `insert into expenses (business_id, category, description, amount, expense_date, payment_method, recorded_by)
           values ($1,$2,$3,$4,$5,$6,$7)`,
          [ctx.business.id, e.category, e.description, e.amount, e.date, e.method, ctx.user.id],
        );
      }
    });
  } catch (error) {
    console.error("saveExpense failed", error);
    return { error: userFacingDbMessage(error, "We couldn't save the expense. Please try again.") };
  }

  return { redirectTo: "/dashboard/expenses" };
}

export async function deleteExpense(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getActionContext();
  if (!ctx) return { redirectTo: "/login" };
  if (!MANAGER_UP.includes(ctx.role)) return { error: "Only managers and above can delete expenses." };

  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return { error: "Expense not found." };

  try {
    await withUser(ctx.user.id, (db) =>
      db.query("delete from expenses where id=$1 and business_id=$2", [id.data, ctx.business.id]),
    );
  } catch (error) {
    console.error("deleteExpense failed", error);
    return { error: "We couldn't delete the expense. Please try again." };
  }
  return { redirectTo: "/dashboard/expenses" };
}

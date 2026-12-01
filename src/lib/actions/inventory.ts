"use server";

import { z } from "zod";
import { MANAGER_UP, getActionContext } from "@/lib/auth/context";
import { pgErrorCode, userFacingDbMessage, withUser } from "@/lib/db";
import { money, optionalText, optionalUuid, uuid, wholeNumber } from "@/lib/validation";
import type { FormState } from "@/lib/actions/auth";

const productSchema = z.object({
  id: optionalUuid,
  name: z.string().trim().min(1, "Enter the product name").max(160),
  sku: optionalText(60),
  categoryId: optionalUuid,
  costPrice: money("the cost price"),
  sellingPrice: money("the selling price"),
  stock: wholeNumber("the stock quantity"),
  lowStock: wholeNumber("the low-stock level"),
  unit: z.string().trim().min(1, "Enter a unit").max(30),
  description: optionalText(500),
});

export async function saveProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getActionContext();
  if (!ctx) return { redirectTo: "/login" };
  if (!MANAGER_UP.includes(ctx.role)) return { error: "Only managers and above can change products." };

  const parsed = productSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const p = parsed.data;

  try {
    await withUser(ctx.user.id, async (db) => {
      if (p.id) {
        const res = await db.query(
          `update products
              set name=$3, sku=$4, category_id=$5, cost_price=$6, selling_price=$7,
                  stock_quantity=$8, low_stock_threshold=$9, unit=$10, description=$11
            where id=$1 and business_id=$2`,
          [p.id, ctx.business.id, p.name, p.sku, p.categoryId, p.costPrice, p.sellingPrice, p.stock, p.lowStock, p.unit, p.description],
        );
        if (res.rowCount === 0) throw new Error("Product not found");
      } else {
        await db.query(
          `insert into products (business_id, name, sku, category_id, cost_price, selling_price,
                                 stock_quantity, low_stock_threshold, unit, description)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [ctx.business.id, p.name, p.sku, p.categoryId, p.costPrice, p.sellingPrice, p.stock, p.lowStock, p.unit, p.description],
        );
      }
    });
  } catch (error) {
    if (pgErrorCode(error) === "23505") return { fieldErrors: { sku: ["Another product already uses this SKU"] } };
    console.error("saveProduct failed", error);
    return { error: userFacingDbMessage(error, "We couldn't save the product. Please try again.") };
  }

  return { redirectTo: "/dashboard/inventory" };
}

/** Products are archived, not deleted, so past sales keep their history. */
export async function archiveProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getActionContext();
  if (!ctx) return { redirectTo: "/login" };
  if (!MANAGER_UP.includes(ctx.role)) return { error: "Only managers and above can archive products." };
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return { error: "Product not found." };

  try {
    await withUser(ctx.user.id, (db) =>
      db.query("update products set is_active=false where id=$1 and business_id=$2", [id.data, ctx.business.id]),
    );
  } catch (error) {
    console.error("archiveProduct failed", error);
    return { error: "We couldn't archive the product. Please try again." };
  }
  return { redirectTo: "/dashboard/inventory" };
}

export async function addCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getActionContext();
  if (!ctx) return { redirectTo: "/login" };
  if (!MANAGER_UP.includes(ctx.role)) return { error: "Only managers and above can add categories." };

  const parsed = z.object({ name: z.string().trim().min(1, "Enter a category name").max(80) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  try {
    await withUser(ctx.user.id, (db) =>
      db.query("insert into categories (business_id, name) values ($1,$2)", [ctx.business.id, parsed.data.name]),
    );
  } catch (error) {
    if (pgErrorCode(error) === "23505") return { fieldErrors: { name: ["That category already exists"] } };
    console.error("addCategory failed", error);
    return { error: "We couldn't add the category. Please try again." };
  }
  return { success: "Category added.", refresh: true };
}

export async function deleteCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getActionContext();
  if (!ctx) return { redirectTo: "/login" };
  if (!MANAGER_UP.includes(ctx.role)) return { error: "Only managers and above can delete categories." };
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return { error: "Category not found." };

  try {
    await withUser(ctx.user.id, async (db) => {
      // Products in the category simply become uncategorised.
      await db.query("update products set category_id=null where category_id=$1 and business_id=$2", [id.data, ctx.business.id]);
      await db.query("delete from categories where id=$1 and business_id=$2", [id.data, ctx.business.id]);
    });
  } catch (error) {
    console.error("deleteCategory failed", error);
    return { error: "We couldn't delete the category. Please try again." };
  }
  return { refresh: true };
}

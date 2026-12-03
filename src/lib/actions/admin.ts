"use server";

import { z } from "zod";
import type { FormState } from "@/lib/actions/auth";
import { getSessionUser } from "@/lib/auth/session";
import { userFacingDbMessage, withUser } from "@/lib/db";
import { uuid } from "@/lib/validation";

/**
 * Admin actions. The browser can ask for anything, but the database refuses unless the signed-in user is a
 * platform admin (each SQL function calls _require_platform_admin()), so these cannot be abused by a normal user.
 */
async function run(sql: string, params: unknown[], success: string): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { redirectTo: "/login" };
  try {
    await withUser(user.id, (db) => db.query(sql, params));
    return { success, refresh: true };
  } catch (error) {
    console.error("admin action failed", error);
    return { error: userFacingDbMessage(error, "That didn't work. Please try again.") };
  }
}

const extendSchema = z.object({ businessId: uuid, days: z.coerce.number().int().min(1).max(365) });
export async function adminExtend(_prev: FormState, formData: FormData): Promise<FormState> {
  const p = extendSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) return { error: "Choose a number of days between 1 and 365." };
  return run("select admin_extend_subscription($1,$2,$3)", [p.data.businessId, p.data.days, "admin portal"], `Extended by ${p.data.days} days.`);
}

const planSchema = z.object({ businessId: uuid, plan: z.enum(["trial", "starter", "professional", "business_plus"]) });
export async function adminSetPlan(_prev: FormState, formData: FormData): Promise<FormState> {
  const p = planSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) return { error: "Choose a plan." };
  return run("select admin_set_plan($1,$2)", [p.data.businessId, p.data.plan], "Plan updated.");
}

const suspendSchema = z.object({ businessId: uuid, suspended: z.enum(["true", "false"]) });
export async function adminSetSuspended(_prev: FormState, formData: FormData): Promise<FormState> {
  const p = suspendSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) return { error: "Invalid request." };
  const suspend = p.data.suspended === "true";
  return run("select admin_set_suspended($1,$2,$3)", [p.data.businessId, suspend, "admin portal"], suspend ? "Business suspended." : "Business restored.");
}

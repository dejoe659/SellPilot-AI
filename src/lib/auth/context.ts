import { cache } from "react";
import { redirect } from "next/navigation";
import { withUser } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";

export type BusinessRole = "owner" | "admin" | "manager" | "cashier";

type Business = { id: string; name: string; currency: string };

/**
 * Resolves the signed-in user and their active business membership.
 * Returns null when signed out; `business`/`role` are null until onboarding is done.
 * Cached per request so layouts and pages share one lookup.
 */
export const getSessionContext = cache(async () => {
  const user = await getSessionUser();
  if (!user) return null;

  const { rows } = await withUser(user.id, (db) =>
    db.query<{ role: BusinessRole; id: string; name: string; currency: string }>(
      `select e.role, b.id, b.name, b.currency
         from employees e join businesses b on b.id = e.business_id
        where e.user_id = $1 and e.status = 'active'
        order by e.created_at asc
        limit 1`,
      [user.id],
    ),
  );
  const m = rows[0];

  return {
    user: { id: user.id, email: user.email },
    profile: { fullName: user.fullName || user.email.split("@")[0] },
    business: (m ? { id: m.id, name: m.name, currency: m.currency } : null) as Business | null,
    role: (m?.role ?? null) as BusinessRole | null,
  };
});

export function hasRole(role: BusinessRole | null, allowed: BusinessRole[]) {
  return !!role && allowed.includes(role);
}

export const MANAGER_UP: BusinessRole[] = ["owner", "admin", "manager"];

/** For pages and actions: a signed-in user who has finished onboarding, or redirect. */
export async function requireBusiness() {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  if (!ctx.business || !ctx.role) redirect("/onboarding");
  return { ...ctx, business: ctx.business, role: ctx.role };
}

/** For server actions: the signed-in, onboarded user - or null (the action then returns a redirect to /login). */
export async function getActionContext() {
  const ctx = await getSessionContext();
  if (!ctx?.business || !ctx.role) return null;
  return { ...ctx, business: ctx.business, role: ctx.role };
}

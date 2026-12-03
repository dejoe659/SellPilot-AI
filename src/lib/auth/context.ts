import { cache } from "react";
import { redirect } from "next/navigation";
import { withUser } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";

export type BusinessRole = "owner" | "admin" | "manager" | "cashier";

type Business = { id: string; name: string; currency: string };

export type SubscriptionAccess = {
  plan: string;
  status: string;
  periodEnd: Date | null;
  suspended: boolean;
  /** Paid or trial period still running. Derived from the end date, so an expired plan can never look active. */
  active: boolean;
  daysLeft: number;
};

/**
 * Resolves the signed-in user and their active business membership.
 * Returns null when signed out; `business`/`role` are null until onboarding is done.
 * Cached per request so layouts and pages share one lookup.
 */
export const getSessionContext = cache(async () => {
  const user = await getSessionUser();
  if (!user) return null;

  const { rows } = await withUser(user.id, (db) =>
    db.query<{ role: BusinessRole; id: string; name: string; currency: string; plan: string | null; sub_status: string | null; period_end: Date | null; active: boolean | null; suspended: boolean | null; days_left: number | null }>(
      `select e.role, b.id, b.name, b.currency,
              s.plan::text as plan, s.status::text as sub_status, s.current_period_end as period_end,
              (s.current_period_end > now() and s.status in ('trialing','active') and not s.suspended) as active,
              coalesce(s.suspended, false) as suspended,
              greatest(ceil(extract(epoch from (s.current_period_end - now())) / 86400.0), 0)::int as days_left
         from employees e join businesses b on b.id = e.business_id
         left join subscriptions s on s.business_id = b.id
        where e.user_id = $1 and e.status = 'active'
        order by e.created_at asc
        limit 1`,
      [user.id],
    ),
  );
  const m = rows[0];
  const subscription: SubscriptionAccess = {
    plan: m?.plan ?? "trial",
    status: m?.sub_status ?? "expired",
    periodEnd: m?.period_end ?? null,
    suspended: Boolean(m?.suspended),
    active: Boolean(m?.active),
    daysLeft: m?.days_left ?? 0,
  };

  return {
    user: { id: user.id, email: user.email },
    profile: { fullName: user.fullName || user.email.split("@")[0] },
    business: (m ? { id: m.id, name: m.name, currency: m.currency } : null) as Business | null,
    role: (m?.role ?? null) as BusinessRole | null,
    subscription,
  };
});

export function hasRole(role: BusinessRole | null, allowed: BusinessRole[]) {
  return !!role && allowed.includes(role);
}

export const MANAGER_UP: BusinessRole[] = ["owner", "admin", "manager"];

export const SUBSCRIPTION_PATH = "/dashboard/subscription";

/**
 * For pages: a signed-in user who has finished onboarding, or redirect.
 * An expired subscription sends everyone to the subscription page (which passes allowInactive).
 */
export async function requireBusiness(opts: { allowInactive?: boolean } = {}) {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  if (!ctx.business || !ctx.role) redirect("/onboarding");
  if (!ctx.subscription.active && !opts.allowInactive) redirect(SUBSCRIPTION_PATH);
  return { ...ctx, business: ctx.business, role: ctx.role };
}

/**
 * For server actions: the signed-in, onboarded user with a running subscription - or null.
 * When null, return `await denied()` so the person is sent to the right place.
 */
export async function getActionContext() {
  const ctx = await getSessionContext();
  if (!ctx?.business || !ctx.role || !ctx.subscription.active) return null;
  return { ...ctx, business: ctx.business, role: ctx.role };
}

/** Where to send someone whose action was refused: sign in, or renew. */
export async function denied(): Promise<{ redirectTo: string; error?: string }> {
  const ctx = await getSessionContext();
  if (ctx?.business && !ctx.subscription.active) {
    return { redirectTo: SUBSCRIPTION_PATH, error: ctx.subscription.suspended ? "This account is suspended. Please contact support." : "Your subscription has ended. Renew to keep using SellPilot AI." };
  }
  return { redirectTo: "/login" };
}

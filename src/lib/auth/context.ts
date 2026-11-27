import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type BusinessRole = "owner" | "admin" | "manager" | "cashier";

export type AppContext = {
  user: { id: string; email: string };
  profile: { fullName: string };
  business: { id: string; name: string; currency: string };
  role: BusinessRole;
};

/**
 * Resolves the signed-in user, their profile and their active business membership.
 * Returns null when signed out; `business`/`role` are null until onboarding is done.
 * Cached per request so layouts and pages share one lookup.
 */
export const getSessionContext = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase
      .from("employees")
      .select("role, business:businesses(id, name, currency)")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(1),
  ]);

  const membership = memberships?.[0] as
    | { role: BusinessRole; business: { id: string; name: string; currency: string } | null }
    | undefined;

  return {
    user: { id: user.id, email: user.email ?? "" },
    profile: { fullName: (profile?.full_name as string) || user.email?.split("@")[0] || "there" },
    business: membership?.business ?? null,
    role: membership?.business ? membership.role : null,
  };
});

export function hasRole(role: BusinessRole | null, allowed: BusinessRole[]) {
  return !!role && allowed.includes(role);
}

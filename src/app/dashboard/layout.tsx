import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/shell";
import { getSessionContext, hasRole } from "@/lib/auth/context";
import { SubscriptionBanner } from "@/components/subscription/banner";
import { MODULES } from "@/lib/modules";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  if (!ctx.business || !ctx.role) redirect("/onboarding");

  const role = ctx.role;
  const nav = [
    // Dashboard shows profit/expenses, so it is limited to manager and above.
    ...(hasRole(role, ["owner", "admin", "manager"]) ? [{ slug: "dashboard", label: "Dashboard" }] : []),
    ...MODULES.filter((m) => m.roles.includes(role)).map(({ slug, label }) => ({ slug, label })),
  ];

  return (
    <DashboardShell nav={nav} businessName={ctx.business.name} userName={ctx.profile.fullName} role={role}>
      <SubscriptionBanner sub={ctx.subscription} canPay={role === "owner"} />
      {children}
    </DashboardShell>
  );
}

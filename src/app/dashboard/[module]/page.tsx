import { notFound, redirect } from "next/navigation";
import { Hammer } from "lucide-react";
import { SUBSCRIPTION_PATH, getSessionContext } from "@/lib/auth/context";
import { getModule } from "@/lib/modules";

/** Placeholder for modules that ship in later phases. Role access is enforced here too. */
export default async function ModulePage({ params }: { params: Promise<{ module: string }> }) {
  const { module: slug } = await params;
  const mod = getModule(slug);
  if (!mod) notFound();

  const ctx = await getSessionContext();
  if (!ctx?.role) redirect("/login");
  if (!ctx.subscription.active) redirect(SUBSCRIPTION_PATH);
  if (!mod.roles.includes(ctx.role)) redirect(ctx.role === "cashier" ? "/dashboard/sales" : "/dashboard");

  return (
    <div className="animate-fade-up mx-auto max-w-2xl py-16 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-electric-50 text-electric-600">
        <Hammer className="h-6 w-6" />
      </span>
      <h1 className="mt-5 text-2xl font-bold tracking-tight text-navy-950">{mod.label}</h1>
      <p className="mt-2 text-navy-500">{mod.description}</p>
      <p className="mt-6 inline-block rounded-full bg-navy-50 px-3.5 py-1 text-xs font-semibold text-navy-600">
        Arrives in Phase {mod.phase}
      </p>
    </div>
  );
}

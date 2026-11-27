import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { OnboardingForm } from "@/components/auth/auth-forms";
import { getSessionContext } from "@/lib/auth/context";

export const metadata: Metadata = { title: "Set up your business" };

export default async function OnboardingPage() {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  if (ctx.business) redirect("/dashboard");

  return (
    <AuthShell
      title={`Welcome, ${ctx.profile.fullName.split(" ")[0]}!`}
      subtitle="Tell us about your business to set up your workspace."
    >
      <OnboardingForm />
    </AuthShell>
  );
}

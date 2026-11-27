import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/auth-forms";
import { getSessionContext } from "@/lib/auth/context";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage() {
  // The recovery link signs the user in via /auth/callback; no session = invalid/expired link.
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login?error=link_expired");

  return (
    <AuthShell title="Choose a new password" subtitle="Pick something strong you haven't used before.">
      <ResetPasswordForm />
    </AuthShell>
  );
}

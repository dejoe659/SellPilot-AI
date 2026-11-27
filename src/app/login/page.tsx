import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/auth-forms";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getSessionUser()) redirect("/dashboard");
  const { next } = await searchParams;
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to manage your business."
      footer={
        <>
          New to SellPilot AI?{" "}
          <Link href="/register" className="font-semibold text-electric-600 hover:text-electric-700">
            Create an account
          </Link>
        </>
      }
    >
      <LoginForm next={next} />
    </AuthShell>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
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
      {error === "link_expired" && (
        <p role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
          That link has expired or was already used. Please sign in or request a new one.
        </p>
      )}
      <LoginForm next={next} />
    </AuthShell>
  );
}

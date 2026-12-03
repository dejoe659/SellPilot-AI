import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { requirePlatformAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

const NAV = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/businesses", label: "Businesses" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/activity", label: "Activity log" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePlatformAdmin();
  return (
    <div className="min-h-screen bg-navy-50/40">
      <header className="border-b border-navy-100 bg-navy-950 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <span className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="h-5 w-5 text-electric-400" /> SellPilot AI · Platform admin
          </span>
          <span className="text-xs text-navy-200">{user.email}</span>
        </div>
        <nav aria-label="Admin" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 pb-2 sm:px-5">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm text-navy-100 hover:bg-white/10">
              {n.label}
            </Link>
          ))}
          <Link href="/dashboard" className="ml-auto whitespace-nowrap rounded-lg px-3 py-1.5 text-sm text-navy-300 hover:bg-white/10">
            Back to app
          </Link>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}

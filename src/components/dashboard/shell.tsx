"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Boxes,
  CreditCard,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptText,
  ShoppingCart,
  Sparkles,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { cn } from "@/lib/cn";
import { signOut } from "@/lib/actions/auth";
import { ActionForm } from "@/components/ui/action-form";
import { LowStockBell } from "@/components/dashboard/low-stock-bell";

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  sales: ShoppingCart,
  inventory: Boxes,
  customers: Users,
  expenses: Wallet,
  invoices: FileText,
  assistant: Sparkles,
  subscription: CreditCard,
};

type NavItem = { slug: string; label: string };

export function DashboardShell({
  nav,
  businessName,
  userName,
  role,
  children,
}: {
  nav: NavItem[];
  businessName: string;
  userName: string;
  role: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => setOpen(false), [pathname]);

  const items = nav.map((n) => ({
    ...n,
    href: n.slug === "dashboard" ? "/dashboard" : `/dashboard/${n.slug}`,
  }));

  const sidebar = (
    <div className="flex h-full flex-col bg-navy-950 text-white">
      <div className="flex items-center justify-between px-5 py-5">
        <Logo light />
        <button className="rounded-lg p-1.5 text-navy-200 hover:bg-white/10 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="Main">
        {items.map(({ slug, label, href }) => {
          const Icon = ICONS[slug] ?? ReceiptText;
          const active = href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(href);
          return (
            <Link
              key={slug}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200",
                active
                  ? "bg-electric-500 text-white shadow-glow"
                  : "text-navy-200 hover:bg-white/8 hover:text-white",
              )}
            >
              <Icon className={cn("h-[18px] w-[18px]", !active && "text-navy-300 group-hover:text-electric-300")} />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="mb-2 flex items-center gap-3 rounded-xl px-3 py-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-electric-500/20 text-sm font-bold text-electric-300">
            {userName.charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{userName}</span>
            <span className="block text-xs capitalize text-navy-300">{role}</span>
          </span>
        </div>
        <ActionForm
          action={signOut}
          buttonClassName="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-navy-200 transition hover:bg-white/8 hover:text-white disabled:opacity-60"
        >
          <LogOut className="h-[18px] w-[18px]" />
          Sign out
        </ActionForm>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[17rem_1fr] print:block">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen lg:block print:hidden">{sidebar}</aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/60 backdrop-blur-sm" onClick={() => setOpen(false)} aria-hidden />
          <aside className="animate-slide-in absolute inset-y-0 left-0 w-72 max-w-[85%]">{sidebar}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-navy-100/70 bg-white/80 px-4 py-3 backdrop-blur sm:px-6 print:hidden">
          <button className="rounded-lg p-2 text-navy-700 hover:bg-navy-50 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-navy-400">Workspace</p>
            <p className="truncate text-sm font-semibold text-navy-950">{businessName}</p>
          </div>
          <LowStockBell />
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 print:p-0">{children}</main>
      </div>
    </div>
  );
}

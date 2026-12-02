import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, Boxes, PackageX, TrendingDown, TrendingUp, Wallet, HandCoins, ShoppingBag } from "lucide-react";
import { SalesChart } from "@/components/dashboard/sales-chart";
import { SUBSCRIPTION_PATH, getSessionContext, hasRole } from "@/lib/auth/context";
import { cn } from "@/lib/cn";
import { formatNaira, formatNumber } from "@/lib/format";
import { withUser } from "@/lib/db";
import type { DashboardSummary } from "@/types/dashboard";

export const metadata: Metadata = { title: "Dashboard" };

const RANGES = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
];

function StatCard({
  title,
  value,
  caption,
  icon: Icon,
  tone = "blue",
  delay = 0,
}: {
  title: string;
  value: string;
  caption: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: "blue" | "amber" | "green" | "red";
  delay?: number;
}) {
  const tones = {
    blue: "bg-electric-50 text-electric-600",
    amber: "bg-amber-50 text-amber-600",
    green: "bg-emerald-50 text-emerald-600",
    red: "bg-red-50 text-red-600",
  };
  return (
    <div className="card animate-fade-up p-5 transition-shadow hover:shadow-lg" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium text-navy-500">{title}</p>
        <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", tones[tone])}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <p className="mt-3 text-2xl font-bold tracking-tight text-navy-950 sm:text-[1.7rem]">{value}</p>
      <p className="mt-1 text-xs text-navy-400">{caption}</p>
    </div>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const ctx = await getSessionContext();
  if (!ctx?.business || !ctx.role) redirect("/onboarding");
  if (!ctx.subscription.active) redirect(SUBSCRIPTION_PATH);
  // Financial overview is limited to manager and above (RLS also hides expenses from cashiers).
  if (!hasRole(ctx.role, ["owner", "admin", "manager"])) redirect("/dashboard/sales");

  const { range } = await searchParams;
  const days = RANGES.some((r) => String(r.days) === range) ? Number(range) : 30;

  let data: unknown = null;
  let invoiceOutstanding = 0;
  try {
    const [summary, inv] = await withUser(ctx.user.id, (db) =>
      Promise.all([
        db.query("select get_dashboard_summary($1, $2) as summary", [ctx.business!.id, days]),
        db.query("select get_invoice_summary($1) as s", [ctx.business!.id]),
      ]),
    );
    data = summary.rows[0]?.summary ?? null;
    invoiceOutstanding = Number(inv.rows[0]?.s?.outstanding ?? 0);
  } catch (error) {
    console.error("dashboard summary failed", error);
  }

  if (!data) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
        <h1 className="mt-3 text-lg font-semibold text-navy-950">We couldn&apos;t load your dashboard</h1>
        <p className="mt-1 text-sm text-navy-500">
          Make sure the database migrations have been applied, then refresh the page.
        </p>
      </div>
    );
  }

  const s = data as DashboardSummary;
  const profitPositive = s.estimated_profit >= 0;
  const firstName = ctx.profile.fullName.split(" ")[0];
  const maxTop = Math.max(1, ...s.top_products.map((p) => Number(p.revenue)));

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="animate-fade-up flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-950">Good day, {firstName}</h1>
          <p className="text-sm text-navy-500">Here&apos;s how {ctx.business.name} is doing.</p>
        </div>
        <div className="inline-flex rounded-xl border border-navy-100 bg-white p-1 text-sm shadow-card" role="group" aria-label="Date range">
          {RANGES.map((r) => (
            <Link
              key={r.days}
              href={`/dashboard?range=${r.days}`}
              aria-current={r.days === days ? "true" : undefined}
              className={cn(
                "rounded-lg px-3.5 py-1.5 font-medium transition",
                r.days === days ? "bg-navy-950 text-white" : "text-navy-500 hover:text-navy-900",
              )}
            >
              {r.label}
            </Link>
          ))}
        </div>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Key figures">
        <StatCard title="Total sales" value={formatNaira(s.total_sales)} caption={`${formatNumber(s.sales_count)} completed sales`} icon={ShoppingBag} delay={0} />
        <StatCard title="Total expenses" value={formatNaira(s.total_expenses)} caption={`Last ${s.range_days} days`} icon={Wallet} tone="amber" delay={60} />
        <StatCard
          title="Estimated profit"
          value={formatNaira(s.estimated_profit)}
          caption="Sales - cost of goods - expenses"
          icon={profitPositive ? TrendingUp : TrendingDown}
          tone={profitPositive ? "green" : "red"}
          delay={120}
        />
        <StatCard
          title="Outstanding debts"
          value={formatNaira(s.outstanding_debts + invoiceOutstanding)}
          caption={invoiceOutstanding > 0 ? `${formatNaira(s.outstanding_debts)} from sales · ${formatNaira(invoiceOutstanding)} invoices` : "Unpaid balances, all time"}
          icon={HandCoins}
          tone={s.outstanding_debts + invoiceOutstanding > 0 ? "red" : "green"}
          delay={180}
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <div className="card animate-fade-up p-5 lg:col-span-2" style={{ animationDelay: "220ms" }}>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold text-navy-950">Sales analytics</h2>
            <div className="flex items-center gap-4 text-xs text-navy-500">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-electric-500" />Sales</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" />Expenses</span>
            </div>
          </div>
          <SalesChart data={s.daily} />
        </div>

        <div className="card animate-fade-up p-5" style={{ animationDelay: "260ms" }}>
          <h2 className="font-semibold text-navy-950">Best-selling products</h2>
          {s.top_products.length === 0 ? (
            <p className="mt-6 text-sm text-navy-400">No sales in this period yet.</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {s.top_products.map((p, i) => (
                <li key={`${p.name}-${i}`}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate font-medium text-navy-800">{p.name}</span>
                    <span className="shrink-0 text-navy-500">{formatNaira(Number(p.revenue))}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-navy-50">
                    <div className="h-full rounded-full bg-electric-500" style={{ width: `${(Number(p.revenue) / maxTop) * 100}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-navy-400">{formatNumber(p.quantity)} sold</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <div className="card animate-fade-up p-5 lg:col-span-2" style={{ animationDelay: "300ms" }}>
          <h2 className="font-semibold text-navy-950">Inventory summary</h2>
          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { label: "Active products", value: formatNumber(s.inventory.products), Icon: Boxes },
              { label: "Units in stock", value: formatNumber(s.inventory.units), Icon: Boxes },
              { label: "Low stock", value: formatNumber(s.inventory.low_stock), Icon: AlertTriangle },
              { label: "Out of stock", value: formatNumber(s.inventory.out_of_stock), Icon: PackageX },
            ].map(({ label, value, Icon }) => (
              <div key={label} className="rounded-xl bg-navy-50/60 p-4">
                <Icon className="h-4 w-4 text-electric-600" />
                <dd className="mt-2 text-xl font-bold text-navy-950">{value}</dd>
                <dt className="text-xs text-navy-500">{label}</dt>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm text-navy-500">
            Stock value at cost: <span className="font-semibold text-navy-900">{formatNaira(s.inventory.stock_value)}</span>
          </p>
        </div>

        <div className="card animate-fade-up p-5" style={{ animationDelay: "340ms" }}>
          <h2 className="font-semibold text-navy-950">Needs restocking</h2>
          {s.low_stock_items.length === 0 ? (
            <p className="mt-6 text-sm text-navy-400">All products are well stocked.</p>
          ) : (
            <ul className="mt-4 divide-y divide-navy-50">
              {s.low_stock_items.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="truncate font-medium text-navy-800">{p.name}</span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      p.stock_quantity === 0 ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-700",
                    )}
                  >
                    {p.stock_quantity === 0 ? "Out of stock" : `${p.stock_quantity} left`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Download, Plus } from "lucide-react";
import { Badge, EmptyState, PageHeader, TableCard, td, th } from "@/components/ui/page";
import { MANAGER_UP, hasRole, requireBusiness } from "@/lib/auth/context";
import { cn } from "@/lib/cn";
import { RANGE_LABELS, formatDay, resolveRange, type RangeKey } from "@/lib/dates";
import { withUser } from "@/lib/db";
import { formatNaira, formatNumber } from "@/lib/format";
import { num } from "@/lib/validation";

export const metadata: Metadata = { title: "Expenses" };

const METHOD: Record<string, string> = { cash: "Cash", transfer: "Transfer", pos: "POS", card: "Card", paystack: "Paystack", other: "Other" };

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
}) {
  const ctx = await requireBusiness();
  if (!hasRole(ctx.role, MANAGER_UP)) redirect("/dashboard/sales");

  const range = resolveRange(await searchParams);

  const { byCategory, byMonth, rows } = await withUser(ctx.user.id, async (db) => {
    const args = [ctx.business.id, range.from, range.to];
    const [cat, month, list] = await Promise.all([
      db.query(
        `select min(category) as category, sum(amount) as total, count(*)::int as n
           from expenses where business_id=$1 and expense_date between $2 and $3
          group by lower(category) order by total desc`,
        args,
      ),
      db.query(
        `select to_char(date_trunc('month', expense_date), 'YYYY-MM') as month, sum(amount) as total
           from expenses where business_id=$1 and expense_date between $2 and $3
          group by 1 order by 1`,
        args,
      ),
      db.query(
        `select e.id, e.category, e.description, e.amount, e.expense_date::text as day, e.payment_method
           from expenses e where e.business_id=$1 and e.expense_date between $2 and $3
          order by e.expense_date desc, e.created_at desc limit 500`,
        args,
      ),
    ]);
    return { byCategory: cat.rows, byMonth: month.rows, rows: list.rows };
  });

  const total = byCategory.reduce((sum, c) => sum + num(c.total), 0);
  const count = byCategory.reduce((sum, c) => sum + c.n, 0);
  const maxCat = Math.max(1, ...byCategory.map((c) => num(c.total)));
  const maxMonth = Math.max(1, ...byMonth.map((m) => num(m.total)));

  const link = (key: Exclude<RangeKey, "custom">) => `/dashboard/expenses?range=${key}`;
  const exportHref = `/api/expenses/export?from=${range.from}&to=${range.to}`;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Expenses"
        subtitle={`${range.label}: ${formatDay(range.from)} to ${formatDay(range.to)}`}
        action={
          <div className="flex gap-2">
            <a href={exportHref} className="btn-ghost" download>
              <Download className="h-4 w-4" /> Export CSV
            </a>
            <Link href="/dashboard/expenses/new" className="btn-primary">
              <Plus className="h-4 w-4" /> Record expense
            </Link>
          </div>
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2 text-sm">
          {(Object.keys(RANGE_LABELS) as Exclude<RangeKey, "custom">[]).map((key) => (
            <Link
              key={key}
              href={link(key)}
              aria-current={range.key === key ? "true" : undefined}
              className={cn("rounded-full px-3.5 py-1.5 font-medium transition", range.key === key ? "bg-navy-950 text-white" : "bg-white text-navy-500 hover:text-navy-900")}
            >
              {RANGE_LABELS[key]}
            </Link>
          ))}
        </div>
        <form className="flex flex-wrap items-center gap-2 text-sm" aria-label="Custom date range">
          <input type="hidden" name="range" value="custom" />
          <input type="date" name="from" defaultValue={range.from} className="input w-auto py-1.5" aria-label="From date" required />
          <span className="text-navy-400">to</span>
          <input type="date" name="to" defaultValue={range.to} className="input w-auto py-1.5" aria-label="To date" required />
          <button className="btn-ghost py-1.5">Apply</button>
        </form>
      </div>

      <section className="grid gap-4 sm:grid-cols-3" aria-label="Summary">
        <div className="card animate-fade-up p-5">
          <p className="text-sm text-navy-500">Total spent</p>
          <p className="mt-2 text-2xl font-bold text-navy-950">{formatNaira(total)}</p>
        </div>
        <div className="card animate-fade-up p-5">
          <p className="text-sm text-navy-500">Expenses recorded</p>
          <p className="mt-2 text-2xl font-bold text-navy-950">{formatNumber(count)}</p>
        </div>
        <div className="card animate-fade-up p-5">
          <p className="text-sm text-navy-500">Biggest category</p>
          <p className="mt-2 truncate text-2xl font-bold text-navy-950">{byCategory[0]?.category ?? "-"}</p>
        </div>
      </section>

      {rows.length > 0 && (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="card animate-fade-up p-5">
            <h2 className="font-semibold text-navy-950">By category</h2>
            <ul className="mt-4 space-y-4">
              {byCategory.map((c) => (
                <li key={c.category}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate font-medium text-navy-800">{c.category}</span>
                    <span className="shrink-0 text-navy-500">
                      {formatNaira(num(c.total))} <span className="text-xs text-navy-400">({total > 0 ? Math.round((num(c.total) / total) * 100) : 0}%)</span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-navy-50">
                    <div className="h-full rounded-full bg-amber-500" style={{ width: `${(num(c.total) / maxCat) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="card animate-fade-up p-5">
            <h2 className="font-semibold text-navy-950">By month</h2>
            <ul className="mt-4 space-y-4">
              {byMonth.map((m) => (
                <li key={m.month}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium text-navy-800">{formatDay(`${m.month}-01`).replace(/^1 /, "")}</span>
                    <span className="text-navy-500">{formatNaira(num(m.total))}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-navy-50">
                    <div className="h-full rounded-full bg-electric-500" style={{ width: `${(num(m.total) / maxMonth) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <TableCard>
        {rows.length === 0 ? (
          <EmptyState title="No expenses in this period" text="Record rent, transport, salaries and other costs so your profit figures are accurate." href="/dashboard/expenses/new" cta="Record an expense" />
        ) : (
          <table className="min-w-full divide-y divide-navy-50">
            <thead className="bg-navy-50/50">
              <tr>
                <th className={th}>Date</th>
                <th className={th}>Category</th>
                <th className={th}>Note</th>
                <th className={th}>Paid by</th>
                <th className={cn(th, "text-right")}>Amount</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-50">
              {rows.map((e) => (
                <tr key={e.id} className="transition hover:bg-navy-50/40">
                  <td className={cn(td, "whitespace-nowrap")}>{formatDay(e.day)}</td>
                  <td className={td}>
                    <Badge tone="amber">{e.category}</Badge>
                  </td>
                  <td className={cn(td, "max-w-xs truncate")}>{e.description ?? <span className="text-navy-300">-</span>}</td>
                  <td className={td}>{METHOD[e.payment_method] ?? e.payment_method}</td>
                  <td className={cn(td, "text-right font-medium text-navy-900")}>{formatNaira(num(e.amount))}</td>
                  <td className={cn(td, "text-right")}>
                    <Link href={`/dashboard/expenses/${e.id}`} className="font-semibold text-electric-600 hover:text-electric-700">
                      Edit
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableCard>
      {rows.length >= 500 && <p className="text-center text-xs text-navy-400">Showing the 500 most recent expenses. Narrow the date range or export to CSV for everything.</p>}
    </div>
  );
}

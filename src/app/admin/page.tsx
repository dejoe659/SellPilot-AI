import { PageHeader } from "@/components/ui/page";
import { adminQuery, requirePlatformAdmin } from "@/lib/admin";
import { formatNaira, formatNumber } from "@/lib/format";

type Overview = { businesses: number; users: number; paid: number; trialing: number; expired: number; suspended: number; revenue_total: number; revenue_30d: number; new_7d: number };

export default async function AdminOverview() {
  const user = await requirePlatformAdmin();
  const o = await adminQuery<Overview>(user.id, "select admin_overview() as r");

  const cards: { label: string; value: string; note?: string }[] = [
    { label: "Businesses", value: formatNumber(o.businesses), note: `${o.new_7d} new in the last 7 days` },
    { label: "Users", value: formatNumber(o.users) },
    { label: "Paying", value: formatNumber(o.paid), note: "active paid plans" },
    { label: "On trial", value: formatNumber(o.trialing) },
    { label: "Expired", value: formatNumber(o.expired), note: "need to renew" },
    { label: "Suspended", value: formatNumber(o.suspended) },
    { label: "Revenue, last 30 days", value: formatNaira(Number(o.revenue_30d)) },
    { label: "Revenue, all time", value: formatNaira(Number(o.revenue_total)) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Overview" subtitle="Accounts and subscriptions across the whole platform. Customer sales, stock and invoices are never shown here." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="card p-5">
            <p className="text-sm text-navy-500">{c.label}</p>
            <p className="mt-1 text-2xl font-bold text-navy-950">{c.value}</p>
            {c.note && <p className="mt-0.5 text-xs text-navy-400">{c.note}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

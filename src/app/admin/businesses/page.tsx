import Link from "next/link";
import { BusinessActions } from "@/components/admin/business-actions";
import { Badge, EmptyState, PageHeader, TableCard, td, th } from "@/components/ui/page";
import { adminQuery, requirePlatformAdmin } from "@/lib/admin";
import { formatDay } from "@/lib/dates";
import { planLabel } from "@/lib/plans";

type Row = { id: string; name: string; created_at: string; owner_email: string; owner_name: string; plan: string | null; status: string | null; current_period_end: string | null; suspended: boolean; active: boolean; members: number };

export default async function AdminBusinesses({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requirePlatformAdmin();
  const { q } = await searchParams;
  const search = (q ?? "").trim().slice(0, 100);
  const rows = await adminQuery<Row[]>(user.id, "select admin_list_businesses($1, 100, 0) as r", [search || null]);

  return (
    <div className="space-y-5">
      <PageHeader title="Businesses" subtitle={`${rows.length} shown${search ? ` for "${search}"` : ""}`} />
      <form className="flex gap-2" role="search">
        <input name="q" defaultValue={search} placeholder="Search by business name or owner email" aria-label="Search" className="input max-w-md" maxLength={100} />
        <button className="btn-primary" type="submit">
          Search
        </button>
        {search && (
          <Link href="/admin/businesses" className="btn-ghost">
            Clear
          </Link>
        )}
      </form>

      <TableCard>
        {rows.length === 0 ? (
          <EmptyState title="No businesses found" text="Try a different search." />
        ) : (
          <table className="w-full">
            <thead className="border-b border-navy-100 bg-navy-50/50">
              <tr>
                <th className={th}>Business</th>
                <th className={th}>Owner</th>
                <th className={th}>Plan</th>
                <th className={th}>Access until</th>
                <th className={th}>Status</th>
                <th className={th}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-50">
              {rows.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className={td}>
                    <span className="font-semibold text-navy-950">{r.name}</span>
                    <span className="block text-xs text-navy-400">
                      Joined {formatDay(r.created_at.slice(0, 10))} · {r.members} member{r.members === 1 ? "" : "s"}
                    </span>
                  </td>
                  <td className={td}>
                    {r.owner_name}
                    <span className="block text-xs text-navy-400">{r.owner_email}</span>
                  </td>
                  <td className={td}>{planLabel(r.plan ?? "trial")}</td>
                  <td className={td}>{r.current_period_end ? formatDay(r.current_period_end.slice(0, 10)) : "—"}</td>
                  <td className={td}>
                    <Badge tone={r.suspended ? "red" : r.active ? (r.status === "trialing" ? "blue" : "green") : "amber"}>
                      {r.suspended ? "Suspended" : r.active ? (r.status === "trialing" ? "Trial" : "Active") : "Expired"}
                    </Badge>
                  </td>
                  <td className={td}>
                    <BusinessActions businessId={r.id} plan={r.plan ?? "trial"} suspended={r.suspended} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableCard>
    </div>
  );
}

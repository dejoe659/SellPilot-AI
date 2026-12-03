import { EmptyState, PageHeader, TableCard, td, th } from "@/components/ui/page";
import { adminQuery, requirePlatformAdmin } from "@/lib/admin";

type Row = { id: number; action: string; details: Record<string, unknown>; created_at: string; admin_email: string | null; business: string | null };
const when = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });
const LABEL: Record<string, string> = { extend_subscription: "Extended subscription", set_plan: "Changed plan", suspend: "Suspended", restore: "Restored" };

function describe(a: Row) {
  const d = a.details ?? {};
  if (a.action === "extend_subscription") return `+${d.days} days`;
  if (a.action === "set_plan") return `${d.from} → ${d.to}`;
  return d.reason ? String(d.reason) : "";
}

export default async function AdminActivity() {
  const user = await requirePlatformAdmin();
  const rows = await adminQuery<Row[]>(user.id, "select admin_list_audit(100) as r");
  return (
    <div className="space-y-5">
      <PageHeader title="Activity log" subtitle="Every change made from this portal: who, what and when." />
      <TableCard>
        {rows.length === 0 ? (
          <EmptyState title="No activity yet" text="Actions you take in the admin portal are recorded here." />
        ) : (
          <table className="w-full">
            <thead className="border-b border-navy-100 bg-navy-50/50">
              <tr>
                <th className={th}>When</th>
                <th className={th}>Admin</th>
                <th className={th}>Action</th>
                <th className={th}>Business</th>
                <th className={th}>Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-50">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className={td}>{when.format(new Date(r.created_at))}</td>
                  <td className={td}>{r.admin_email ?? "—"}</td>
                  <td className={td}>{LABEL[r.action] ?? r.action}</td>
                  <td className={td}>{r.business ?? "—"}</td>
                  <td className={td}>{describe(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableCard>
    </div>
  );
}

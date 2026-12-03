import { Badge, EmptyState, PageHeader, TableCard, td, th } from "@/components/ui/page";
import { adminQuery, requirePlatformAdmin } from "@/lib/admin";
import { formatNaira } from "@/lib/format";
import { planLabel } from "@/lib/plans";

type Row = { id: string; amount: number; status: string; reference: string; created_at: string; paid_at: string | null; plan: string | null; business: string };
const when = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });

export default async function AdminPayments() {
  const user = await requirePlatformAdmin();
  const rows = await adminQuery<Row[]>(user.id, "select admin_list_payments(100) as r");
  return (
    <div className="space-y-5">
      <PageHeader title="Payments" subtitle="Subscription payments through Paystack, newest first." />
      <TableCard>
        {rows.length === 0 ? (
          <EmptyState title="No payments yet" text="Subscription payments will appear here." />
        ) : (
          <table className="w-full">
            <thead className="border-b border-navy-100 bg-navy-50/50">
              <tr>
                <th className={th}>When</th>
                <th className={th}>Business</th>
                <th className={th}>Plan</th>
                <th className={th}>Amount</th>
                <th className={th}>Status</th>
                <th className={th}>Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-50">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className={td}>{when.format(new Date(r.paid_at ?? r.created_at))}</td>
                  <td className={td}>{r.business}</td>
                  <td className={td}>{planLabel(r.plan ?? "")}</td>
                  <td className={td}>{formatNaira(Number(r.amount))}</td>
                  <td className={td}>
                    <Badge tone={r.status === "success" ? "green" : r.status === "pending" ? "amber" : "red"}>{r.status === "success" ? "Paid" : r.status === "pending" ? "Pending" : "Failed"}</Badge>
                  </td>
                  <td className={`${td} font-mono text-xs`}>{r.reference}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableCard>
    </div>
  );
}

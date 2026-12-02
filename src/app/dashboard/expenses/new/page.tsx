import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ExpenseForm } from "@/components/expenses/expense-form";
import { PageHeader } from "@/components/ui/page";
import { MANAGER_UP, hasRole, requireBusiness } from "@/lib/auth/context";
import { lagosToday } from "@/lib/dates";
import { withUser } from "@/lib/db";

export const metadata: Metadata = { title: "Record expense" };

export default async function NewExpensePage() {
  const ctx = await requireBusiness();
  if (!hasRole(ctx.role, MANAGER_UP)) redirect("/dashboard/sales");

  const { rows } = await withUser(ctx.user.id, (db) =>
    db.query("select distinct category from expenses where business_id=$1 order by category limit 100", [ctx.business.id]),
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Record expense" subtitle="Money going out of the business." />
      <ExpenseForm today={lagosToday()} knownCategories={rows.map((r) => r.category)} />
    </div>
  );
}

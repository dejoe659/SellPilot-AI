import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ExpenseForm } from "@/components/expenses/expense-form";
import { ActionForm } from "@/components/ui/action-form";
import { PageHeader } from "@/components/ui/page";
import { deleteExpense } from "@/lib/actions/expenses";
import { MANAGER_UP, hasRole, requireBusiness } from "@/lib/auth/context";
import { lagosToday } from "@/lib/dates";
import { withUser } from "@/lib/db";
import { num, uuid } from "@/lib/validation";

export const metadata: Metadata = { title: "Edit expense" };

export default async function EditExpensePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireBusiness();
  if (!hasRole(ctx.role, MANAGER_UP)) redirect("/dashboard/sales");

  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();

  const { expense, categories } = await withUser(ctx.user.id, async (db) => {
    const [e, c] = await Promise.all([
      db.query(
        "select id, category, description, amount, expense_date::text as day, payment_method from expenses where id=$1 and business_id=$2",
        [id, ctx.business.id],
      ),
      db.query("select distinct category from expenses where business_id=$1 order by category limit 100", [ctx.business.id]),
    ]);
    return { expense: e.rows[0], categories: c.rows.map((r) => r.category as string) };
  });
  if (!expense) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Edit expense" subtitle={expense.category} />
      <ExpenseForm
        today={lagosToday()}
        knownCategories={categories}
        expense={{
          id: expense.id,
          category: expense.category,
          description: expense.description,
          amount: num(expense.amount),
          date: expense.day,
          method: expense.payment_method,
        }}
      />

      <div className="card flex flex-col items-start justify-between gap-3 border-red-100 p-5 sm:flex-row sm:items-center">
        <div>
          <p className="font-semibold text-navy-950">Delete this expense</p>
          <p className="text-sm text-navy-500">It will be removed from your reports and profit figures.</p>
        </div>
        <ActionForm
          action={deleteExpense}
          fields={{ id: expense.id }}
          confirmText="Delete this expense? This cannot be undone."
          buttonClassName="btn border border-red-200 text-red-600 hover:bg-red-50"
        >
          Delete
        </ActionForm>
      </div>
    </div>
  );
}

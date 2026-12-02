import { NextResponse, type NextRequest } from "next/server";
import { MANAGER_UP, getSessionContext } from "@/lib/auth/context";
import { isValidDate } from "@/lib/dates";
import { withUser } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Spreadsheet apps run text that starts with = + - @ as a formula; a leading quote stops that. */
function cell(value: unknown) {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(request: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx?.business || !ctx.role) return new NextResponse("Please sign in.", { status: 401 });
  if (!ctx.subscription.active) return new NextResponse("Your subscription has ended. Renew to export.", { status: 402 });
  if (!MANAGER_UP.includes(ctx.role)) return new NextResponse("Not allowed.", { status: 403 });

  const from = request.nextUrl.searchParams.get("from") ?? "";
  const to = request.nextUrl.searchParams.get("to") ?? "";
  if (!isValidDate(from) || !isValidDate(to) || from > to) return new NextResponse("Invalid date range.", { status: 400 });

  const businessId = ctx.business.id;
  const { rows } = await withUser(ctx.user.id, (db) =>
    db.query(
      `select e.expense_date::text as day, e.category, e.description, e.amount, e.payment_method, u.full_name as recorded_by
         from expenses e left join users u on u.id = e.recorded_by
        where e.business_id=$1 and e.expense_date between $2 and $3
        order by e.expense_date, e.created_at`,
      [businessId, from, to],
    ),
  );

  const lines = [["Date", "Category", "Note", "Amount (NGN)", "Paid by", "Recorded by"].join(",")];
  let total = 0;
  for (const r of rows) {
    total += Number(r.amount);
    lines.push([r.day, r.category, r.description, Number(r.amount).toFixed(2), r.payment_method, r.recorded_by].map(cell).join(","));
  }
  lines.push(["", "", "TOTAL", total.toFixed(2), "", ""].join(","));

  return new NextResponse("﻿" + lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="expenses_${from}_to_${to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

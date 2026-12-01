import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/context";
import { withUser } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Number of active products at or below their low-stock level, for the signed-in user's business. */
export async function GET() {
  const ctx = await getSessionContext();
  if (!ctx?.business) {
    return NextResponse.json({ count: 0 }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const businessId = ctx.business.id;

  try {
    const { rows } = await withUser(ctx.user.id, (db) =>
      db.query(
        "select count(*)::int as n from products where business_id=$1 and is_active and stock_quantity <= low_stock_threshold",
        [businessId],
      ),
    );
    return NextResponse.json({ count: rows[0]?.n ?? 0 }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("low-stock count failed", error);
    return NextResponse.json({ count: 0 }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}

import { NextResponse, type NextRequest } from "next/server";
import { getSessionContext } from "@/lib/auth/context";
import { withSystem, withUser } from "@/lib/db";
import { verifyTransaction } from "@/lib/paystack";
import { siteUrl } from "@/lib/site";
import { applyConfirmedPayment } from "@/lib/subscription-verify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Paystack sends the customer back here after paying. We never trust the query string: the transaction is
 * verified server-side with the secret key, then the database checks amount and currency before activating.
 */
export async function GET(request: NextRequest) {
  const back = (status: string) => NextResponse.redirect(`${siteUrl()}/dashboard/subscription?status=${status}`);

  const ctx = await getSessionContext();
  if (!ctx?.business) return NextResponse.redirect(`${siteUrl()}/login?next=/dashboard/subscription`);

  const reference = request.nextUrl.searchParams.get("reference") ?? request.nextUrl.searchParams.get("trxref") ?? "";
  if (!/^sp_[0-9a-f]{32}$/.test(reference)) return back("unknown");

  // The payment must belong to THIS business (RLS + explicit filter).
  const own = await withUser(ctx.user.id, (db) =>
    db.query("select status from payments where reference=$1 and business_id=$2 and kind='subscription'", [reference, ctx.business!.id]),
  );
  if (own.rowCount === 0) return back("unknown");
  if (own.rows[0].status === "success") return back("success");

  try {
    const tx = await verifyTransaction(reference);
    if (tx.reference !== reference) return back("error");
    if (tx.status === "success") return back((await applyConfirmedPayment(tx)) === "success" ? "success" : "failed");
    if (tx.status === "failed" || tx.status === "abandoned" || tx.status === "reversed") {
      await withSystem((db) => db.query("select fail_subscription_payment($1)", [reference]));
      return back("failed");
    }
    return back("pending");
  } catch (error) {
    console.error("subscription callback failed", error);
    return back("error");
  }
}

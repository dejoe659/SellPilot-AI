import { NextResponse, type NextRequest } from "next/server";
import { pgErrorCode } from "@/lib/db";
import { paystackConfigured, validWebhookSignature } from "@/lib/paystack";
import { applyConfirmedPayment } from "@/lib/subscription-verify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Paystack webhook. Public URL, so the ONLY thing that authorises a request is a valid
 * x-paystack-signature (HMAC-SHA512 of the raw body with our secret key). Unsigned or forged calls get 401
 * and change nothing. Replays are harmless: the database applies each reference once.
 */
export async function POST(request: NextRequest) {
  if (!paystackConfigured()) return new NextResponse("Not configured", { status: 503 });

  const raw = await request.text();
  if (!validWebhookSignature(raw, request.headers.get("x-paystack-signature"))) {
    return new NextResponse("Invalid signature", { status: 401 });
  }

  let event: { event?: string; data?: { reference?: string; amount?: number; currency?: string; status?: string; channel?: string; id?: number; paid_at?: string | null } };
  try {
    event = JSON.parse(raw);
  } catch {
    return new NextResponse("Bad request", { status: 400 });
  }

  const d = event.data;
  if (event.event !== "charge.success" || !d || d.status !== "success" || typeof d.reference !== "string" || typeof d.amount !== "number" || typeof d.currency !== "string") {
    return NextResponse.json({ received: true, ignored: true });
  }

  try {
    await applyConfirmedPayment({ reference: d.reference, amount: d.amount, currency: d.currency, channel: d.channel, id: d.id, paid_at: d.paid_at });
    return NextResponse.json({ received: true });
  } catch (error) {
    // Unknown reference (e.g. another product on the same Paystack account): acknowledge so Paystack stops retrying.
    if (pgErrorCode(error) === "P0002") return NextResponse.json({ received: true, ignored: true });
    console.error("paystack webhook failed", error);
    return new NextResponse("Server error", { status: 500 }); // Paystack will retry
  }
}

import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/context";
import { userFacingDbMessage, withUser, withSystem } from "@/lib/db";
import { initializeTransaction, paystackConfigured } from "@/lib/paystack";
import { planById } from "@/lib/plans";
import { siteUrl } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
const body = z.object({ plan: z.enum(["starter", "professional", "business_plus"]) });

/**
 * Starts a Paystack checkout. The browser sends only a plan id: the amount comes from src/lib/plans.ts,
 * the reference is generated here, and the pending payment is written by a database function that
 * only lets the business OWNER do it.
 */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) return json({ error: "Forbidden." }, 403);

  const ctx = await getSessionContext();
  if (!ctx?.business || !ctx.role) return json({ error: "Please sign in." }, 401);
  if (ctx.role !== "owner") return json({ error: "Only the business owner can change the subscription." }, 403);
  if (!paystackConfigured()) return json({ error: "Online payment isn't set up yet. Please contact support." }, 503);

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Choose a plan." }, 400);
  const plan = planById(parsed.data.plan)!;
  const reference = `sp_${crypto.randomBytes(16).toString("hex")}`;

  try {
    await withUser(ctx.user.id, (db) =>
      db.query("select start_subscription_payment($1,$2,$3,$4)", [ctx.business!.id, plan.id, plan.naira, reference]),
    );
  } catch (error) {
    console.error("start_subscription_payment failed", error);
    return json({ error: userFacingDbMessage(error, "We couldn't start the payment. Please try again.") }, 500);
  }

  try {
    const tx = await initializeTransaction({
      email: ctx.user.email,
      amountKobo: plan.naira * 100,
      reference,
      callbackUrl: `${siteUrl()}/api/subscription/callback`,
      metadata: { business_id: ctx.business.id, plan: plan.id },
    });
    return json({ url: tx.authorization_url });
  } catch (error) {
    console.error("paystack initialize failed", error);
    await withSystem((db) => db.query("select fail_subscription_payment($1)", [reference])).catch(() => undefined);
    return json({ error: "We couldn't reach Paystack. Please try again in a moment." }, 502);
  }
}

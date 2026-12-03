import type { Metadata } from "next";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { PlanButton } from "@/components/subscription/plan-button";
import { Badge, PageHeader } from "@/components/ui/page";
import { requireBusiness } from "@/lib/auth/context";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/dates";
import { withUser } from "@/lib/db";
import { formatNaira } from "@/lib/format";
import { PLANS, planLabel } from "@/lib/plans";

export const metadata: Metadata = { title: "Subscription" };

const MESSAGES: Record<string, { tone: "ok" | "warn" | "bad"; text: string }> = {
  success: { tone: "ok", text: "Payment received. Your subscription is active." },
  pending: { tone: "warn", text: "Your payment is still being confirmed. This page updates once Paystack confirms it; refresh in a minute." },
  failed: { tone: "bad", text: "The payment didn't go through, so you haven't been charged for a plan. You can try again below." },
  error: { tone: "bad", text: "We couldn't confirm your payment just now. If you were charged, it will be applied automatically; otherwise try again." },
  unknown: { tone: "bad", text: "We couldn't find that payment." },
};

export default async function SubscriptionPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const ctx = await requireBusiness({ allowInactive: true });
  const { status } = await searchParams;
  const flash = status ? MESSAGES[status] : undefined;
  const sub = ctx.subscription;
  const isOwner = ctx.role === "owner" && !sub.suspended;

  const payments = await withUser(ctx.user.id, async (db) =>
    ctx.role === "cashier"
      ? []
      : (
          await db.query(
            "select amount, status, paid_at, created_at, gateway_payload->>'plan' as plan from payments where business_id=$1 and kind='subscription' order by created_at desc limit 12",
            [ctx.business.id],
          )
        ).rows,
  );

  const dateTime = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title="Subscription" subtitle="Choose a plan and pay securely with Paystack." />

      {flash && (
        <div role="status" className={cn("flex items-start gap-2 rounded-xl border px-4 py-3 text-sm font-medium", flash.tone === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : flash.tone === "warn" ? "border-amber-200 bg-amber-50 text-amber-800" : "border-red-200 bg-red-50 text-red-700")}>
          {flash.tone === "ok" ? <CheckCircle2 className="mt-0.5 h-4 w-4" /> : flash.tone === "warn" ? <Clock className="mt-0.5 h-4 w-4" /> : <XCircle className="mt-0.5 h-4 w-4" />}
          {flash.text}
        </div>
      )}

      <section className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="text-sm text-navy-500">Current plan</p>
          <p className="mt-1 text-2xl font-bold text-navy-950">{planLabel(sub.plan)}</p>
          <p className="mt-1 text-sm text-navy-500">
            {sub.periodEnd ? (sub.active ? `Active until ${formatDay(sub.periodEnd)}` : `Ended on ${formatDay(sub.periodEnd)}`) : "No active plan"}
            {sub.active && <> · {sub.daysLeft} day{sub.daysLeft === 1 ? "" : "s"} left</>}
          </p>
        </div>
        <Badge tone={sub.active ? (sub.daysLeft <= 5 ? "amber" : "green") : "red"}>{sub.suspended ? "Suspended" : sub.active ? (sub.status === "trialing" ? "Trial" : "Active") : "Expired"}</Badge>
      </section>

      {sub.suspended ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          This account has been suspended. Your data is safe. Please contact support to restore access.
        </p>
      ) : (
        !sub.active && <p className="text-sm text-navy-600">Your data is safe. Choose a plan to pick up where you left off.</p>
      )}

      <section className="grid gap-4 md:grid-cols-3">
        {PLANS.map((p) => {
          const current = sub.plan === p.id && sub.status === "active";
          const highlight = p.id === "professional";
          return (
            <div key={p.id} className={cn("card flex flex-col p-5", highlight && "ring-2 ring-electric-500")}>
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-navy-950">{p.name}</h2>
                {current && <Badge tone="green">Current</Badge>}
              </div>
              <p className="mt-3 text-3xl font-bold tracking-tight text-navy-950">
                {formatNaira(p.naira)}
                <span className="text-sm font-medium text-navy-400"> / month</span>
              </p>
              <p className="mt-2 flex-1 text-sm text-navy-500">{p.blurb}</p>
              <div className="mt-5">
                {isOwner ? <PlanButton plan={p.id} label={current ? "Renew 30 days" : sub.active && sub.status === "active" ? "Switch to this plan" : "Subscribe"} highlight={highlight} /> : <p className="text-xs text-navy-400">Only the business owner can pay.</p>}
              </div>
            </div>
          );
        })}
      </section>
      <p className="text-xs text-navy-400">Each payment adds 30 days. Renew early and you keep the days you have left. Payments are processed by Paystack; SellPilot AI never sees your card details.</p>

      {payments.length > 0 && (
        <section className="card overflow-hidden">
          <h2 className="border-b border-navy-100 px-5 py-3 font-semibold text-navy-950">Payment history</h2>
          <ul className="divide-y divide-navy-50 text-sm">
            {payments.map((p, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <span className="text-navy-600">
                  {planLabel(p.plan ?? "")} · {dateTime.format(p.paid_at ?? p.created_at)}
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-medium text-navy-900">{formatNaira(Number(p.amount))}</span>
                  <Badge tone={p.status === "success" ? "green" : p.status === "pending" ? "amber" : "red"}>{p.status === "success" ? "Paid" : p.status === "pending" ? "Pending" : "Failed"}</Badge>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

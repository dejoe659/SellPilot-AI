import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import type { SubscriptionAccess } from "@/lib/auth/context";

/** Shown across the dashboard when the plan has ended or is about to. */
export function SubscriptionBanner({ sub, canPay }: { sub: SubscriptionAccess; canPay: boolean }) {
  if (sub.active && sub.daysLeft > 5) return null;
  const trial = sub.status === "trialing";
  const text = sub.suspended
    ? "This account is suspended. Please contact support."
    : !sub.active
    ? `Your ${trial ? "free trial" : "subscription"} has ended.`
    : `Your ${trial ? "free trial" : "subscription"} ends in ${sub.daysLeft} day${sub.daysLeft === 1 ? "" : "s"}.`;
  return (
    <div role="status" className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm print:hidden ${sub.active ? "border-amber-200 bg-amber-50 text-amber-800" : "border-red-200 bg-red-50 text-red-700"}`}>
      <span className="flex items-center gap-2 font-medium">
        <AlertTriangle className="h-4 w-4 shrink-0" /> {text}
      </span>
      <Link href="/dashboard/subscription" className="font-semibold underline underline-offset-2">
        {canPay ? "Choose a plan" : "View details"}
      </Link>
    </div>
  );
}

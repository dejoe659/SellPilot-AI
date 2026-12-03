"use client";

import { adminExtend, adminSetPlan, adminSetSuspended } from "@/lib/actions/admin";
import { ActionForm } from "@/components/ui/action-form";
import { useServerForm } from "@/components/ui/use-server-form";

const PLAN_OPTIONS = [
  { value: "trial", label: "Free trial" },
  { value: "starter", label: "Starter" },
  { value: "professional", label: "Professional" },
  { value: "business_plus", label: "Business Plus" },
];

const small = "rounded-lg border border-navy-200 px-2.5 py-1 text-xs font-semibold text-navy-700 hover:bg-navy-50 disabled:opacity-60";

function PlanForm({ businessId, plan }: { businessId: string; plan: string }) {
  const { state, onSubmit, busy } = useServerForm(adminSetPlan, "Change this business's plan?");
  return (
    <form onSubmit={onSubmit} className="flex items-center gap-1.5">
      <input type="hidden" name="businessId" value={businessId} />
      <select name="plan" defaultValue={plan} aria-label="Plan" className="rounded-lg border border-navy-200 px-2 py-1 text-xs">
        {PLAN_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <button type="submit" disabled={busy} className={small}>
        Set
      </button>
      {state.error && (
        <span role="alert" className="text-xs text-red-600">
          {state.error}
        </span>
      )}
    </form>
  );
}

export function BusinessActions({ businessId, plan, suspended }: { businessId: string; plan: string; suspended: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ActionForm action={adminExtend} fields={{ businessId, days: "7" }} buttonClassName={small}>
        +7 days
      </ActionForm>
      <ActionForm action={adminExtend} fields={{ businessId, days: "30" }} buttonClassName={small}>
        +30 days
      </ActionForm>
      <PlanForm businessId={businessId} plan={plan} />
      <ActionForm
        action={adminSetSuspended}
        fields={{ businessId, suspended: suspended ? "false" : "true" }}
        confirmText={suspended ? "Restore this business?" : "Suspend this business? Its users will lose access until restored."}
        buttonClassName={`${small} ${suspended ? "" : "border-red-200 text-red-600 hover:bg-red-50"}`}
      >
        {suspended ? "Restore" : "Suspend"}
      </ActionForm>
    </div>
  );
}

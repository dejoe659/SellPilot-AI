import "server-only";
import { withSystem } from "@/lib/db";

export type ApplyResult = "success" | "failed";

/**
 * Applies a payment that has ALREADY been confirmed by Paystack (verify API or a signature-checked webhook).
 * The database re-checks the reference, amount (kobo -> naira) and currency, and is idempotent.
 */
export async function applyConfirmedPayment(tx: { reference: string; amount: number; currency: string; channel?: string; id?: number; paid_at?: string | null }): Promise<ApplyResult> {
  const details = { id: tx.id ?? null, channel: tx.channel ?? null, paid_at: tx.paid_at ?? null, currency: tx.currency };
  const { rows } = await withSystem((db) =>
    db.query("select complete_subscription_payment($1,$2,$3,$4::jsonb) as r", [tx.reference, tx.amount / 100, tx.currency, JSON.stringify(details)]),
  );
  const r = rows[0].r as { applied: boolean; already?: boolean; rejected?: boolean };
  return r.applied || r.already ? "success" : "failed";
}

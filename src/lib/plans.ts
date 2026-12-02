export type PlanId = "starter" | "professional" | "business_plus";

/** Prices live on the server only: the browser sends a plan id, never an amount. */
export const PLANS: { id: PlanId; name: string; naira: number; blurb: string }[] = [
  { id: "starter", name: "Starter", naira: 5_000, blurb: "For a single shop or online vendor getting organised." },
  { id: "professional", name: "Professional", naira: 10_000, blurb: "For growing businesses with a busier team." },
  { id: "business_plus", name: "Business Plus", naira: 20_000, blurb: "For established businesses that run on their numbers." },
];

export const PERIOD_DAYS = 30;
export const planById = (id: unknown) => PLANS.find((p) => p.id === id);
export const planLabel = (id: string) => (id === "trial" ? "Free trial" : (planById(id)?.name ?? id));

/** Date helpers. All business dates are calendar days in Nigerian time (Africa/Lagos), as YYYY-MM-DD strings. */

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export const lagosToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

export function isValidDate(value: string) {
  if (!ISO.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

const toIso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (value: string) => new Date(`${value}T00:00:00Z`);

export function addDays(value: string, days: number) {
  const d = utc(value);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

export type RangeKey = "month" | "last-month" | "90d" | "year" | "custom";

export const RANGE_LABELS: Record<Exclude<RangeKey, "custom">, string> = {
  month: "This month",
  "last-month": "Last month",
  "90d": "Last 90 days",
  year: "This year",
};

/** Turns `?range=...&from=...&to=...` into a safe inclusive date range. Falls back to "this month". */
export function resolveRange(params: { range?: string; from?: string; to?: string }) {
  const today = lagosToday();
  const monthStart = `${today.slice(0, 7)}-01`;

  if (params.range === "custom" && params.from && params.to && isValidDate(params.from) && isValidDate(params.to)) {
    const from = params.from <= params.to ? params.from : params.to;
    const to = params.from <= params.to ? params.to : params.from;
    if (utc(to).getTime() - utc(from).getTime() <= 5 * 366 * 86_400_000) {
      return { key: "custom" as RangeKey, from, to, label: `${from} to ${to}` };
    }
  }
  if (params.range === "last-month") {
    const to = addDays(monthStart, -1);
    return { key: "last-month" as RangeKey, from: `${to.slice(0, 7)}-01`, to, label: RANGE_LABELS["last-month"] };
  }
  if (params.range === "90d") return { key: "90d" as RangeKey, from: addDays(today, -89), to: today, label: RANGE_LABELS["90d"] };
  if (params.range === "year") return { key: "year" as RangeKey, from: `${today.slice(0, 4)}-01-01`, to: today, label: RANGE_LABELS.year };
  return { key: "month" as RangeKey, from: monthStart, to: today, label: RANGE_LABELS.month };
}

export function formatDay(value: string | Date) {
  const d = typeof value === "string" ? new Date(`${value}T00:00:00Z`) : value;
  return new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

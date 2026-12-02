const naira = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

const compact = new Intl.NumberFormat("en-NG", { notation: "compact", maximumFractionDigits: 1 });

export const formatNaira = (value: number) => naira.format(value || 0);
export const formatCompact = (value: number) => compact.format(value || 0);
export const formatNumber = (value: number) => new Intl.NumberFormat("en-NG").format(value || 0);

export function formatShortDate(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-NG", { day: "numeric", month: "short" });
}

const nairaExact = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Invoices show kobo (VAT often produces decimals): "₦134,375.00". */
export const formatNairaExact = (value: number) => nairaExact.format(value || 0);

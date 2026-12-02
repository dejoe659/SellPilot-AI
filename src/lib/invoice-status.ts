export const INVOICE_STATUS: Record<string, { label: string; tone: "green" | "amber" | "red" | "blue" | "gray" }> = {
  paid: { label: "Paid", tone: "green" },
  partially_paid: { label: "Part-paid", tone: "amber" },
  sent: { label: "Unpaid", tone: "blue" },
  overdue: { label: "Overdue", tone: "red" },
  cancelled: { label: "Cancelled", tone: "gray" },
  draft: { label: "Draft", tone: "gray" },
};


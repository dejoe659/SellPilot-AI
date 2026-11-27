import type { BusinessRole } from "@/lib/auth/context";

export type ModuleDef = {
  slug: string;
  label: string;
  description: string;
  roles: BusinessRole[];
  phase: number;
};

const ALL: BusinessRole[] = ["owner", "admin", "manager", "cashier"];
const MANAGERS: BusinessRole[] = ["owner", "admin", "manager"];

/** Sidebar modules. `roles` controls who sees (and may open) each one. */
export const MODULES: ModuleDef[] = [
  { slug: "sales", label: "Sales", description: "Record sales, add products to a transaction and print receipts.", roles: ALL, phase: 2 },
  { slug: "inventory", label: "Inventory", description: "Manage products, categories, stock levels and low-stock alerts.", roles: ALL, phase: 2 },
  { slug: "customers", label: "Customers", description: "Customer profiles, purchase history and outstanding balances.", roles: ALL, phase: 2 },
  { slug: "expenses", label: "Expenses", description: "Record and categorize expenses and generate reports.", roles: MANAGERS, phase: 3 },
  { slug: "invoices", label: "Invoices", description: "Create professional invoices, download PDFs and track payment status.", roles: MANAGERS, phase: 3 },
  { slug: "assistant", label: "AI Assistant", description: "Ask questions about your real business data and get actionable insights.", roles: MANAGERS, phase: 4 },
  { slug: "subscription", label: "Subscription", description: "Choose a plan and pay securely with Paystack.", roles: ["owner", "admin"], phase: 5 },
];

export const getModule = (slug: string) => MODULES.find((m) => m.slug === slug);

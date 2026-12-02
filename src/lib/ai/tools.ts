import type { PoolClient } from "pg";
import type Anthropic from "@anthropic-ai/sdk";
import { withUser } from "@/lib/db";

/**
 * Read-only business tools for the assistant.
 *
 * Security model: the business id and user id come from the signed-in session and are bound here,
 * never from the model. Every query runs through withUser(), so Row Level Security applies exactly
 * as it does for the person using the app. Results are capped so a large business cannot blow up the prompt.
 */
export const TOOLS: Anthropic.Tool[] = [
  {
    name: "get_business_overview",
    description:
      "Sales total, number of sales, expenses, estimated profit, outstanding customer debts and an inventory summary for the last N days, plus daily trend data. Use for 'how is my business doing' questions.",
    input_schema: { type: "object", properties: { days: { type: "integer", minimum: 1, maximum: 365, description: "Look-back window in days (default 30)" } } },
  },
  {
    name: "get_top_products",
    description: "Best-selling products in the last N days by units sold, with revenue and gross profit.",
    input_schema: {
      type: "object",
      properties: { days: { type: "integer", minimum: 1, maximum: 365 }, limit: { type: "integer", minimum: 1, maximum: 20 } },
    },
  },
  {
    name: "get_slow_products",
    description: "Active products in stock that sold the fewest units (or none) in the last N days. Use for 'what is not selling' questions.",
    input_schema: { type: "object", properties: { days: { type: "integer", minimum: 1, maximum: 365 }, limit: { type: "integer", minimum: 1, maximum: 20 } } },
  },
  {
    name: "get_low_stock",
    description: "Products that are out of stock or at/below their low-stock threshold.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_expenses_summary",
    description: "Expenses for the last N days grouped by category, with the total.",
    input_schema: { type: "object", properties: { days: { type: "integer", minimum: 1, maximum: 365 } } },
  },
  {
    name: "get_receivables",
    description: "Money owed to the business: customers with unpaid sale balances (largest first) and the unpaid/overdue invoice summary.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_top_customers",
    description: "Customers who spent the most in the last N days.",
    input_schema: { type: "object", properties: { days: { type: "integer", minimum: 1, maximum: 365 }, limit: { type: "integer", minimum: 1, maximum: 20 } } },
  },
];

const clampInt = (v: unknown, fallback: number, min: number, max: number) => {
  const n = typeof v === "number" ? Math.floor(v) : Number.NaN;
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : fallback;
};
const num = (v: unknown) => Number(v ?? 0);

async function run(db: PoolClient, businessId: string, name: string, input: Record<string, unknown>): Promise<unknown> {
  const days = clampInt(input.days, 30, 1, 365);
  const limit = clampInt(input.limit, 5, 1, 20);
  // Business "days" are Africa/Lagos calendar days.
  const since = `((now() at time zone 'Africa/Lagos')::date - ($2::int - 1))`;

  switch (name) {
    case "get_business_overview": {
      const { rows } = await db.query("select get_dashboard_summary($1,$2) as s", [businessId, days]);
      return { period_days: days, ...rows[0].s };
    }
    case "get_top_products": {
      const { rows } = await db.query(
        `select si.product_name as product, sum(si.quantity)::int as units_sold, sum(si.line_total) as revenue,
                sum(si.quantity * (si.unit_price - si.unit_cost)) as gross_profit
           from sale_items si join sales s on s.id = si.sale_id and s.business_id = si.business_id
          where si.business_id=$1 and s.status <> 'cancelled' and (s.sold_at at time zone 'Africa/Lagos')::date >= ${since}
          group by si.product_name order by units_sold desc limit $3`,
        [businessId, days, limit],
      );
      return { period_days: days, products: rows.map((r) => ({ ...r, revenue: num(r.revenue), gross_profit: num(r.gross_profit) })) };
    }
    case "get_slow_products": {
      const { rows } = await db.query(
        `select p.name as product, p.stock_quantity as in_stock, p.selling_price,
                coalesce(sum(si.quantity) filter (where s.status <> 'cancelled' and (s.sold_at at time zone 'Africa/Lagos')::date >= ${since}), 0)::int as units_sold
           from products p
           left join sale_items si on si.product_id = p.id and si.business_id = p.business_id
           left join sales s on s.id = si.sale_id and s.business_id = si.business_id
          where p.business_id=$1 and p.is_active and p.stock_quantity > 0
          group by p.id order by units_sold asc, p.stock_quantity desc limit $3`,
        [businessId, days, limit],
      );
      return { period_days: days, products: rows.map((r) => ({ ...r, selling_price: num(r.selling_price) })) };
    }
    case "get_low_stock": {
      const { rows } = await db.query(
        `select name as product, stock_quantity as in_stock, low_stock_threshold as threshold
           from products where business_id=$1 and is_active and stock_quantity <= low_stock_threshold
          order by stock_quantity, name limit 25`,
        [businessId],
      );
      return { count: rows.length, products: rows };
    }
    case "get_expenses_summary": {
      const { rows } = await db.query(
        `select category, sum(amount) as total, count(*)::int as entries from expenses
          where business_id=$1 and expense_date >= ${since} group by category order by total desc limit 25`,
        [businessId, days],
      );
      const categories = rows.map((r) => ({ category: r.category, total: num(r.total), entries: r.entries }));
      return { period_days: days, total: categories.reduce((s, c) => s + c.total, 0), categories };
    }
    case "get_receivables": {
      const [debtors, inv] = await Promise.all([
        db.query(
          `select c.name as customer, sum(s.total_amount - s.amount_paid) as owed
             from sales s join customers c on c.id = s.customer_id and c.business_id = s.business_id
            where s.business_id=$1 and s.status <> 'cancelled'
            group by c.id having sum(s.total_amount - s.amount_paid) > 0 order by owed desc limit 15`,
          [businessId],
        ),
        db.query("select get_invoice_summary($1) as s", [businessId]),
      ]);
      return { customers_owing: debtors.rows.map((r) => ({ customer: r.customer, owed: num(r.owed) })), invoices: inv.rows[0].s };
    }
    case "get_top_customers": {
      const { rows } = await db.query(
        `select c.name as customer, count(*)::int as purchases, sum(s.total_amount) as spent
           from sales s join customers c on c.id = s.customer_id and c.business_id = s.business_id
          where s.business_id=$1 and s.status <> 'cancelled' and (s.sold_at at time zone 'Africa/Lagos')::date >= ${since}
          group by c.id order by spent desc limit $3`,
        [businessId, days, limit],
      );
      return { period_days: days, customers: rows.map((r) => ({ ...r, spent: num(r.spent) })) };
    }
    default:
      return { error: "Unknown tool" };
  }
}

export async function runTool(userId: string, businessId: string, name: string, input: unknown): Promise<string> {
  try {
    const args = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
    const result = await withUser(userId, (db) => run(db, businessId, name, args));
    const text = JSON.stringify(result);
    return text.length > 12_000 ? text.slice(0, 12_000) + "…(truncated)" : text;
  } catch (error) {
    console.error(`assistant tool ${name} failed`, error);
    return JSON.stringify({ error: "That data could not be loaded right now." });
  }
}

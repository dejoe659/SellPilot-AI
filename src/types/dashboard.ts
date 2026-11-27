/** Shape returned by the `get_dashboard_summary` Postgres function. */
export type DashboardSummary = {
  range_days: number;
  total_sales: number;
  sales_count: number;
  total_cogs: number;
  total_expenses: number;
  estimated_profit: number;
  outstanding_debts: number;
  inventory: {
    products: number;
    units: number;
    stock_value: number;
    low_stock: number;
    out_of_stock: number;
  };
  daily: { date: string; sales: number; expenses: number }[];
  top_products: { name: string; quantity: number; revenue: number }[];
  low_stock_items: { id: string; name: string; stock_quantity: number; low_stock_threshold: number }[];
};

"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompact, formatNaira, formatShortDate } from "@/lib/format";

type Point = { date: string; sales: number; expenses: number };

export function SalesChart({ data }: { data: Point[] }) {
  const empty = data.every((d) => d.sales === 0 && d.expenses === 0);

  if (empty) {
    return (
      <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-navy-100 text-sm text-navy-400">
        No sales or expenses recorded in this period yet.
      </div>
    );
  }

  return (
    <div className="h-72 w-full" role="img" aria-label="Sales and expenses over time">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <defs>
            <linearGradient id="gSales" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2f6bff" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#2f6bff" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="gExp" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e1e7f3" vertical={false} />
          <XAxis dataKey="date" tickFormatter={formatShortDate} tick={{ fill: "#6482b8", fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis tickFormatter={(v: number) => formatCompact(v)} tick={{ fill: "#6482b8", fontSize: 11 }} tickLine={false} axisLine={false} width={52} />
          <Tooltip
            formatter={(value, name) => [formatNaira(Number(value)), name === "sales" ? "Sales" : "Expenses"]}
            labelFormatter={(label) => formatShortDate(String(label))}
            contentStyle={{ borderRadius: 12, border: "1px solid #e1e7f3", boxShadow: "0 8px 24px -12px rgba(16,26,53,.2)" }}
          />
          <Area type="monotone" dataKey="sales" stroke="#2f6bff" strokeWidth={2.5} fill="url(#gSales)" />
          <Area type="monotone" dataKey="expenses" stroke="#f59e0b" strokeWidth={2} fill="url(#gExp)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

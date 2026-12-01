"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip as ReTooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { IncidentFlowPoint } from "@/services/dashboard-gamification";

/**
 * Reported vs resolved incidents per day (last 14 days).
 * Client component — Recharts requires the browser for responsiveness.
 */
export function IncidentFlowChart({ data }: { data: IncidentFlowPoint[] }) {
  return (
    <div>
      <div className="h-44 w-full" role="img" aria-label="Bar chart of incidents reported versus resolved per day over the last two weeks">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -24 }} barGap={2}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--color-faint)" }} tickLine={false} axisLine={{ stroke: "var(--color-line)" }} interval="preserveStartEnd" />
            <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--color-faint)" }} tickLine={false} axisLine={false} />
            <ReTooltip
              cursor={{ fill: "var(--color-unknown-soft)" }}
              contentStyle={{
                background: "var(--color-navy)",
                border: "1px solid var(--color-navy-line)",
                borderRadius: 8,
                fontSize: 12,
                color: "var(--color-navy-text)",
              }}
            />
            <Legend wrapperStyle={{ fontSize: 11 }} iconSize={9} />
            <Bar dataKey="reported" name="Reported" fill="var(--color-accent)" radius={[3, 3, 0, 0]} maxBarSize={14} />
            <Bar dataKey="resolved" name="Resolved" fill="var(--color-ok)" radius={[3, 3, 0, 0]} maxBarSize={14} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-muted">
        Daily incident flow from the audit trail. A sustained gap between reported and resolved bars
        means open work is accumulating.
      </p>
    </div>
  );
}

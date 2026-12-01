"use client";

import Link from "next/link";
import { AlertTriangle, Wrench } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn, formatDate } from "@/lib/utils";

export interface MachineBoardEntry {
  id: string;
  code: string;
  name: string;
  category: string;
  status: string;
  location: string | null;
  activeOrders: string[];
  nextMaintenanceDue: Date | string | null;
  openIncidents: { count: number; codes: string[] };
}

/** Left-edge status bar colour per machine state. */
const STATUS_BAR: Record<string, string> = {
  OPERATIONAL: "bg-ok",
  IDLE: "bg-line-strong",
  UNDER_MAINTENANCE: "bg-warn",
  DOWN: "bg-danger",
  RETIRED: "bg-line-strong",
};

/**
 * Machine status board: every machine as a clickable tile with live state,
 * current load, open-incident indicator and next service window.
 */
export function MachineStatusBoard({
  machines,
  className,
}: {
  machines: MachineBoardEntry[];
  className?: string;
}) {
  return (
    <div className={cn("grid gap-2 sm:grid-cols-2 xl:grid-cols-3", className)}>
      {machines.map((m) => (
        <Link
          key={m.id}
          href={`/machines/${m.id}`}
          className="group relative overflow-hidden rounded-lg border border-line bg-surface px-3.5 py-3 pl-4 shadow-[0_1px_2px_rgba(28,25,23,0.05)] transition-all hover:border-accent/40 hover:shadow-[0_2px_8px_rgba(28,25,23,0.09)]"
        >
          <span
            className={cn(
              "absolute inset-y-0 left-0 w-1 transition-colors",
              STATUS_BAR[m.status] ?? "bg-line-strong",
            )}
          />
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-[13px] font-semibold tracking-tight">{m.code}</p>
              <p className="truncate text-xs text-muted">{m.name}</p>
            </div>
            <StatusBadge status={m.status} className="shrink-0 pt-0.5" />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-faint">
            <span className="uppercase tracking-wide">{m.category}</span>
            {m.activeOrders.length > 0 ? (
              <span className="font-mono text-foreground">{m.activeOrders.join(" · ")}</span>
            ) : (
              <span>no active orders</span>
            )}
            <span className="inline-flex items-center gap-1">
              <Wrench size={10} />
              next svc {formatDate(m.nextMaintenanceDue)}
            </span>
            {m.openIncidents.count > 0 ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex items-center gap-1 rounded border border-danger/25 bg-danger-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-danger">
                    <AlertTriangle size={10} />
                    {m.openIncidents.count}
                  </span>
                </TooltipTrigger>
                <TooltipContent>
                  Open incident{m.openIncidents.count === 1 ? "" : "s"}: {m.openIncidents.codes.join(", ")}
                </TooltipContent>
              </Tooltip>
            ) : null}
          </div>
        </Link>
      ))}
    </div>
  );
}

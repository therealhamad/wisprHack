import Link from "next/link";
import { ArrowRight, CircleCheck, CircleDashed, ListChecks } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardKicker, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PriorityBadge } from "@/components/ui/status-badge";
import type { ObjectiveItem } from "@/services/dashboard-gamification";
import { cn } from "@/lib/utils";

/**
 * Operational objectives: outstanding recommended actions and open incident
 * work. Every item links to its real incident; pending items are visibly
 * NOT complete. Progress notes are computed from order quantities only.
 */
export function ObjectivesPanel({ objectives }: { objectives: ObjectiveItem[] }) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardKicker>Operational objectives</CardKicker>
          <CardTitle className="flex items-center gap-1.5">
            <ListChecks size={14} className="text-accent" />
            Outstanding work
          </CardTitle>
          <CardDescription>
            Recommended actions and incident follow-ups awaiting completion.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-2 pt-3">
        {objectives.length === 0 ? (
          <p className="flex items-center gap-2 rounded-md bg-ok-soft px-3 py-2.5 text-xs text-ok">
            <CircleCheck size={14} />
            No outstanding objectives — every action is decided and completed.
          </p>
        ) : (
          objectives.map((o) => {
            const approved = o.approvalStatus === "APPROVED";
            return (
              <Link
                key={o.actionId}
                href={`/incidents/${o.incidentId}`}
                className="group flex items-start gap-3 rounded-md border border-line bg-surface-sunken px-3.5 py-2.5 transition-colors hover:border-accent/40"
              >
                {approved ? (
                  <CircleDashed size={15} className="mt-0.5 shrink-0 text-accent" />
                ) : (
                  <span className="mt-0.5 flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full border border-warn/50 bg-warn-soft text-[9px] font-bold text-warn">
                    ?
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium">
                    {o.actionTitle}
                    {!approved ? (
                      <Badge tone="warn">needs approval</Badge>
                    ) : o.executionStatus === "IN_PROGRESS" ? (
                      <Badge tone="info">in progress</Badge>
                    ) : null}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-faint">
                    <span className="font-mono">{o.incidentCode}</span> · {o.title}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted">
                    {o.machineCode ? <span className="font-mono">{o.machineCode}</span> : null}
                    {o.orderNumbers.length > 0 ? (
                      <span className="font-mono">{o.orderNumbers.join(" · ")}</span>
                    ) : null}
                    {o.department ? <span className="uppercase tracking-wide text-faint">{o.department.toLowerCase()}</span> : null}
                    <PriorityBadge priority={o.priority} />
                    {o.progressNote ? <span className="text-ok">{o.progressNote}</span> : null}
                  </div>
                </div>
                <ArrowRight
                  size={13}
                  className={cn("mt-1 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent")}
                />
              </Link>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}

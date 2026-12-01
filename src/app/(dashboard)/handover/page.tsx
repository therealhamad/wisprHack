export const dynamic = "force-dynamic";

import { PageHeader } from "@/components/ui/page";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge, PriorityBadge } from "@/components/ui/status-badge";
import { Badge } from "@/components/ui/badge";
import { buildHandoverData } from "@/services/handover-service";
import { HandoverSummary } from "@/components/handover/handover-summary";
import { formatRelative } from "@/lib/utils";


export default async function HandoverPage() {
  const data = await buildHandoverData();
  const summary = (await import("@/services/handover-service")).renderHandoverText(data);

  return (
    <div>
      <PageHeader
        title="Shift handover"
        description="Everything the next shift needs, generated strictly from incident records — unresolved work, risks and pending approvals."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Unresolved incidents ({data.unresolvedIncidents.length})</CardTitle>
              <CardDescription>Carried into the next shift.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5 pt-3">
            {data.unresolvedIncidents.length === 0 ? (
              <p className="text-xs italic text-muted">All incidents are resolved.</p>
            ) : (
              data.unresolvedIncidents.map((i) => (
                <div key={i.code} className="rounded-lg border border-line p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[13px] font-semibold">{i.code}</span>
                    <PriorityBadge priority={i.priority} />
                    <StatusBadge status={i.status} />
                    {i.machineCode ? <Badge tone="neutral">{i.machineCode}</Badge> : null}
                  </div>
                  <p className="mt-1">{i.title}</p>
                  <p className="mt-1 text-[11px] text-faint">Last update: {i.latestUpdate}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Orders at risk ({data.ordersAtRisk.length})</CardTitle>
              <CardDescription>Flagged, machine-affected or deadline-tight.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5 pt-3">
            {data.ordersAtRisk.length === 0 ? (
              <p className="text-xs italic text-muted">No orders currently at risk.</p>
            ) : (
              data.ordersAtRisk.map((o) => (
                <div key={o.orderNumber} className="rounded-lg border border-line p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[13px] font-semibold">{o.orderNumber}</span>
                    <StatusBadge status={o.status} />
                    {o.machineCode ? <Badge tone="neutral">machine {o.machineCode}</Badge> : null}
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {o.productName} · {o.remaining} units remaining · deadline {o.deadline} (
                    {o.daysLeft < 0 ? "overdue" : `${o.daysLeft}d`})
                  </p>
                  {o.linkedIncidentCodes.length > 0 ? (
                    <p className="mt-1 text-[11px] text-faint">Incidents: {o.linkedIncidentCodes.join(", ")}</p>
                  ) : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Machines not available ({data.machinesNotAvailable.length})</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 pt-3">
            {data.machinesNotAvailable.length === 0 ? (
              <p className="text-xs italic text-muted">All machines available.</p>
            ) : (
              data.machinesNotAvailable.map((m) => (
                <div key={m.code} className="flex items-center gap-2 text-sm">
                  <span className="font-medium">{m.code}</span>
                  <span>{m.name}</span>
                  <StatusBadge status={m.status} />
                  <span className="text-[11px] text-faint">{m.note}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Actions awaiting approval ({data.pendingActions.length})</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 pt-3">
            {data.pendingActions.length === 0 ? (
              <p className="text-xs italic text-muted">No pending approvals.</p>
            ) : (
              data.pendingActions.map((a, i) => (
                <div key={i} className="flex items-center gap-2 text-sm">
                  <Badge tone="neutral">{a.incidentCode}</Badge>
                  <span className="min-w-0 flex-1 truncate">{a.title}</span>
                  <PriorityBadge priority={a.priority} />
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <div>
            <CardTitle>Handover summary</CardTitle>
            <CardDescription>
              Generated {formatRelative(data.generatedAt)} · copy-ready for WhatsApp or email. Contains only
              facts from the records above.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <HandoverSummary summary={summary} />
        </CardContent>
      </Card>

      {data.materialsBelowReorder.length > 0 ? (
        <Card className="mt-4">
          <CardHeader>
            <div>
              <CardTitle>Materials below reorder level ({data.materialsBelowReorder.length})</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-1.5 pt-3 text-sm">
            {data.materialsBelowReorder.map((m) => (
              <p key={m.code}>
                <span className="font-medium">{m.code}</span> {m.name}: {m.available} {m.unit} in stock
                (reorder at {m.reorderLevel} {m.unit})
              </p>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

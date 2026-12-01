import Link from "next/link";
import { Mic } from "lucide-react";
import { PageHeader, StatCard, EmptyState } from "@/components/ui/page";
import { Card, CardContent, CardDescription, CardHeader, CardKicker, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, Th, Td, Tr } from "@/components/ui/table";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getDashboardData } from "@/services/dashboard-service";
import { listMachines } from "@/services/machine-service";
import {
  getObjectives,
  getIncidentFlow,
  getIncidentHeatmap,
  getOpenIncidentsByMachine,
} from "@/services/dashboard-gamification";
import { ShiftProgressCard } from "@/components/dashboard/shift-progress-card";
import { ObjectivesPanel } from "@/components/dashboard/objectives-panel";
import { MachineStatusBoard } from "@/components/dashboard/machine-status-board";
import { ConsistencyHeatmap } from "@/components/dashboard/consistency-heatmap";
import { IncidentFlowChart } from "@/components/dashboard/incident-flow-chart";
import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { AlertRow } from "@/components/dashboard/alert-row";
import { CATEGORY_LABELS, type IncidentCategory } from "@/config/domain";
import { cn, formatDate, formatQty } from "@/lib/utils";
import { listOrders, isOrderActive } from "@/services/production-service";

export const dynamic = "force-dynamic";

const DEADLINE_BAR = {
  at_risk: "bg-danger",
  watch: "bg-warn",
  ok: "bg-ok",
  unknown: "bg-line-strong",
} as const;

function deadlineBucket(daysLeft: number): keyof typeof DEADLINE_BAR {
  if (daysLeft < 0) return "at_risk";
  if (daysLeft <= 3) return "at_risk";
  if (daysLeft <= 7) return "watch";
  return "ok";
}

export default async function OverviewPage() {
  const [data, machines, objectives, heatmap, flow, openByMachine] = await Promise.all([
    getDashboardData(),
    listMachines(),
    getObjectives(),
    getIncidentHeatmap(8),
    getIncidentFlow(14),
    getOpenIncidentsByMachine(),
  ]);

  const activeOrders = (await listOrders()).filter((o) => isOrderActive(o.status));
  const totalTarget = activeOrders.reduce((s, o) => s + o.targetQuantity, 0);
  const totalCompleted = activeOrders.reduce((s, o) => s + o.completedQuantity, 0);

  const board = machines.map((m) => ({
    id: m.id,
    code: m.code,
    name: m.name,
    category: m.category,
    status: m.status,
    location: m.location,
    activeOrders: m.productionOrders
      .filter((o) => ["PLANNED", "IN_PROGRESS", "ON_HOLD", "AT_RISK"].includes(o.status))
      .map((o) => o.orderNumber),
    nextMaintenanceDue: m.nextMaintenanceDue,
    openIncidents: openByMachine.get(m.id) ?? { count: 0, codes: [] },
  }));

  return (
    <TooltipProvider>
      <div>
        <PageHeader
          kicker="Control tower"
          title="Operations overview"
          description="Live operational condition of the floor — progress, incidents, machine availability and delivery exposure."
          actions={
            <Link
              href="/incidents/new"
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-[13px] font-medium text-white transition-colors hover:bg-accent-strong"
            >
              <Mic size={15} /> Report incident
            </Link>
          }
        />

        {/* 1 — Production situation */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard label="Active orders" value={data.activeOrders} href="/production" />
          <StatCard
            label="Orders at risk"
            value={data.ordersAtRisk}
            tone={data.ordersAtRisk > 0 ? "warn" : "ok"}
            hint="incident-linked or deadline-tight"
            href="/production"
          />
          <StatCard
            label="Active incidents"
            value={data.activeIncidents}
            tone={data.activeIncidents > 0 ? "warn" : "ok"}
            hint={`${data.criticalIncidents} critical`}
            href="/incidents"
          />
          <StatCard
            label="Machine availability"
            value={`${data.machinesAvailable}/${data.machinesTotal}`}
            tone={data.machinesAvailable < data.machinesTotal ? "warn" : "ok"}
            hint="operational or idle"
            href="/machines"
          />
          <StatCard
            label="Awaiting approval"
            value={data.pendingApprovals}
            tone={data.pendingApprovals > 0 ? "info" : "neutral"}
            hint="recommended actions"
            href="/incidents"
          />
        </div>

        {/* Shift progress + alerts */}
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <ShiftProgressCard
            data={{ totalTarget, totalCompleted, activeOrderCount: activeOrders.length }}
          />
          <Card accent={data.alerts.some((a) => a.severity === "high") ? "danger" : undefined}>
            <CardHeader>
              <div>
                <CardKicker>Attention</CardKicker>
                <CardTitle>Critical alerts</CardTitle>
                <CardDescription>Open high-priority incidents and stock breaches.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 pt-3">
              {data.alerts.length === 0 ? (
                <p className="rounded-md bg-ok-soft px-3 py-2 text-xs text-ok">
                  No critical alerts — all clear on the floor.
                </p>
              ) : (
                data.alerts.map((a, i) => <AlertRow key={i} alert={a} />)
              )}
            </CardContent>
          </Card>
        </div>

        {/* Machine board + objectives */}
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <div>
                <CardKicker>Shop floor</CardKicker>
                <CardTitle>Machine status board</CardTitle>
                <CardDescription>Live states, current load and service windows — click a machine for detail.</CardDescription>
              </div>
              <Link href="/machines" className="text-xs font-medium text-accent hover:underline">
                All machines
              </Link>
            </CardHeader>
            <CardContent className="pt-3">
              <MachineStatusBoard machines={board} />
            </CardContent>
          </Card>
          <ObjectivesPanel objectives={objectives} />
        </div>

        {/* Heatmap + chart */}
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <div>
                <CardKicker>Consistency</CardKicker>
                <CardTitle>Resolution consistency</CardTitle>
                <CardDescription>Daily incident resolutions, last 8 weeks.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-3">
              <ConsistencyHeatmap cells={heatmap} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <div>
                <CardKicker>Incident flow</CardKicker>
                <CardTitle>Reported vs resolved</CardTitle>
                <CardDescription>Last 14 days, from the audit trail.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-3">
              <IncidentFlowChart data={flow} />
            </CardContent>
          </Card>
        </div>

        {/* Incident feed + deadlines/activity rail */}
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <div>
                <CardKicker>Incident feed</CardKicker>
                <CardTitle>Recent incidents</CardTitle>
                <CardDescription>Newest first, including resolved.</CardDescription>
              </div>
              <Link href="/incidents" className="text-xs font-medium text-accent hover:underline">
                View all
              </Link>
            </CardHeader>
            <CardContent className="pt-2">
              {data.recentIncidents.length === 0 ? (
                <EmptyState
                  title="No incidents recorded"
                  description="Reported updates will appear here."
                  className="border-0 bg-transparent py-8"
                />
              ) : (
                <Table>
                  <thead>
                    <tr>
                      <Th>Incident</Th>
                      <Th>Category</Th>
                      <Th>Machine</Th>
                      <Th>Status</Th>
                      <Th>Reported</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentIncidents.map((i) => (
                      <Tr key={i.id}>
                        <Td>
                          <Link href={`/incidents/${i.id}`} className="font-mono text-[13px] font-semibold text-accent hover:underline">
                            {i.code}
                          </Link>
                          <div className="max-w-[22rem] truncate text-xs text-muted">{i.title}</div>
                        </Td>
                        <Td className="text-xs">{CATEGORY_LABELS[i.category as IncidentCategory] ?? i.category}</Td>
                        <Td className="font-mono text-xs">{i.machineCode ?? "—"}</Td>
                        <Td><StatusBadge status={i.status} /></Td>
                        <Td className="whitespace-nowrap text-xs text-muted">{formatDate(i.createdAt)}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <div>
                  <CardKicker>Delivery exposure</CardKicker>
                  <CardTitle>Upcoming deadlines</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 pt-3">
                {data.upcomingDeadlines.length === 0 ? (
                  <p className="text-xs italic text-muted">No active orders with pending work.</p>
                ) : (
                  data.upcomingDeadlines.map((o) => {
                    const bucket = deadlineBucket(o.daysLeft);
                    return (
                      <div key={o.orderNumber}>
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="font-mono text-[13px] font-semibold">{o.orderNumber}</p>
                          <p
                            className={cn(
                              "font-mono text-[11px]",
                              bucket === "at_risk" ? "text-danger" : bucket === "watch" ? "text-warn" : "text-muted",
                            )}
                          >
                            {o.daysLeft < 0 ? "overdue" : o.daysLeft === 0 ? "today" : `${o.daysLeft}d`}
                          </p>
                        </div>
                        <p className="truncate text-xs text-muted">
                          {o.productName} · {formatQty(o.remaining)} units left · {formatDate(o.deadline)}
                        </p>
                        <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-unknown-soft">
                          <div
                            className={cn("h-full rounded-full transition-[width] duration-700", DEADLINE_BAR[bucket])}
                            style={{ width: `${Math.max(6, Math.min(100, ((7 - Math.min(7, Math.max(0, o.daysLeft))) / 7) * 100))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardKicker>Audit trail</CardKicker>
                  <CardTitle>Recent activity</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                {data.activity.length === 0 ? (
                  <p className="text-xs italic text-muted">No activity yet.</p>
                ) : (
                  <ActivityFeed
                    events={data.activity.slice(0, 8).map((a) => ({
                      id: a.id,
                      actor: a.actor,
                      action: a.action,
                      createdAt: a.createdAt,
                      incidentCode: a.incidentCode,
                      newState: null,
                    }))}
                  />
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}

import Link from "next/link";
import { Activity, ArrowRight, Mic, TriangleAlert } from "lucide-react";
import { PageHeader, StatCard, EmptyState } from "@/components/ui/page";
import { Card, CardContent, CardDescription, CardHeader, CardKicker, CardTitle } from "@/components/ui/card";
import { StatusBadge, PriorityBadge } from "@/components/ui/status-badge";
import { Badge } from "@/components/ui/badge";
import { Table, Th, Td, Tr } from "@/components/ui/table";
import { MachineStatusBoard, type MachineBoardEntry } from "@/components/dashboard/machine-status-board";
import { AlertRow } from "@/components/dashboard/alert-row";
import { getDashboardData } from "@/services/dashboard-service";
import { listMachines, activeOrderLoad } from "@/services/machine-service";
import { CATEGORY_LABELS, type IncidentCategory } from "@/config/domain";
import { cn, formatRelative, formatDate } from "@/lib/utils";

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
  const [data, machines] = await Promise.all([getDashboardData(), listMachines()]);

  const board: MachineBoardEntry[] = machines.map((m) => ({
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
  }));

  return (
    <div>
      <PageHeader
        kicker="Control tower"
        title="Operations overview"
        description="Live operational condition of the floor — incidents, machine availability and delivery exposure."
        actions={
          <Link
            href="/incidents/new"
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-[13px] font-medium text-white transition-colors hover:bg-accent-strong"
          >
            <Mic size={15} /> Report incident
          </Link>
        }
      />

      {/* 1 — Production situation at a glance */}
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

      {/* 2 — Critical alerts */}
      <Card accent={data.alerts.some((a) => a.severity === "high") ? "danger" : undefined} className="mt-6">
        <CardHeader>
          <div>
            <CardKicker>Attention</CardKicker>
            <CardTitle className="flex items-center gap-1.5">
              <TriangleAlert size={14} className="text-warn" />
              Critical alerts
            </CardTitle>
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

      {/* 3 — Machine status board */}
      <Card className="mt-4">
        <CardHeader>
          <div>
            <CardKicker>Shop floor</CardKicker>
            <CardTitle>Machines</CardTitle>
            <CardDescription>Live states, current load and service windows.</CardDescription>
          </div>
          <Link href="/machines" className="text-xs font-medium text-accent hover:underline">
            All machines
          </Link>
        </CardHeader>
        <CardContent className="pt-3">
          <MachineStatusBoard machines={board} />
        </CardContent>
      </Card>

      {/* 4/5 — Incident feed + deadlines/activity rail */}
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
                      <Td className="whitespace-nowrap text-xs text-muted">{formatRelative(i.createdAt)}</Td>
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
                        {o.productName} · {o.remaining} units left · {formatDate(o.deadline)}
                      </p>
                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-unknown-soft">
                        <div
                          className={cn("h-full rounded-full", DEADLINE_BAR[bucket])}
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
                <CardTitle className="flex items-center gap-1.5">
                  <Activity size={14} className="text-muted" />
                  Recent activity
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-3">
              {data.activity.length === 0 ? (
                <p className="text-xs italic text-muted">No activity yet.</p>
              ) : (
                <ol className="space-y-3">
                  {data.activity.slice(0, 8).map((a) => (
                    <li key={a.id} className="border-l border-line pl-3 text-xs">
                      <p className="font-mono text-[10px] uppercase tracking-wide text-faint">
                        {formatRelative(a.createdAt)}
                        {a.incidentCode ? ` · ${a.incidentCode}` : ""}
                      </p>
                      <p className="mt-0.5 leading-snug">
                        <span className="font-medium">{a.actor}</span>{" "}
                        <span className="text-muted">{a.action}</span>
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

import Link from "next/link";
import { ArrowRight, Mic } from "lucide-react";
import { PageHeader, StatCard, EmptyState } from "@/components/ui/page";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Badge } from "@/components/ui/badge";
import { Table, Th, Td, Tr } from "@/components/ui/table";
import { getDashboardData } from "@/services/dashboard-service";
import { CATEGORY_LABELS, type IncidentCategory } from "@/config/domain";
import { formatRelative, formatDate } from "@/lib/utils";


export default async function OverviewPage() {
  const data = await getDashboardData();

  return (
    <div>
      <PageHeader
        title="Operations overview"
        description="Live operational picture for Shree Balaji Precision Components."
        actions={
          <Link
            href="/incidents/new"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent/90"
          >
            <Mic size={15} /> Report incident
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Active production orders" value={data.activeOrders} href="/production" />
        <StatCard
          label="Orders potentially at risk"
          value={data.ordersAtRisk}
          tone={data.ordersAtRisk > 0 ? "warn" : "ok"}
          hint="linked to incidents or tight deadlines"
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
          label="Machines available"
          value={`${data.machinesAvailable}/${data.machinesTotal}`}
          tone={data.machinesAvailable < data.machinesTotal ? "warn" : "ok"}
          href="/machines"
        />
        <StatCard
          label="Pending approvals"
          value={data.pendingApprovals}
          tone={data.pendingApprovals > 0 ? "info" : "neutral"}
          hint="recommended actions awaiting a decision"
          href="/incidents"
        />
      </div>

      {data.alerts.length > 0 ? (
        <Card className="mt-6">
          <CardHeader>
            <div>
              <CardTitle>Critical alerts</CardTitle>
              <CardDescription>Items that need attention now.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 pt-3">
            {data.alerts.map((a, i) => (
              <Link
                key={i}
                href={a.href}
                className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2 text-sm transition-colors hover:border-accent/40"
              >
                <Badge tone={a.severity === "high" ? "danger" : "warn"}>
                  {a.severity === "high" ? "critical" : "warning"}
                </Badge>
                <span className="min-w-0 flex-1 truncate">{a.text}</span>
                <ArrowRight size={13} className="shrink-0 text-faint" />
              </Link>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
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
                className="border-0 py-8"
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
                        <Link href={`/incidents/${i.id}`} className="font-medium text-accent hover:underline">
                          {i.code}
                        </Link>
                        <div className="max-w-xs truncate text-xs text-muted">{i.title}</div>
                      </Td>
                      <Td className="text-xs">{CATEGORY_LABELS[i.category as IncidentCategory] ?? i.category}</Td>
                      <Td className="text-xs">{i.machineCode ?? "—"}</Td>
                      <Td><StatusBadge status={i.status} /></Td>
                      <Td className="text-xs text-muted">{formatRelative(i.createdAt)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Upcoming deadlines</CardTitle>
              <CardDescription>Active orders with remaining quantity.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5 pt-3">
            {data.upcomingDeadlines.length === 0 ? (
              <p className="text-xs italic text-muted">No active orders with pending work.</p>
            ) : (
              data.upcomingDeadlines.map((o) => (
                <div key={o.orderNumber} className="flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{o.orderNumber}</p>
                    <p className="truncate text-xs text-muted">
                      {o.productName} · {o.remaining} units left
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={o.daysLeft <= 3 ? "text-xs font-medium text-danger" : "text-xs text-muted"}>
                      {formatDate(o.deadline)}
                    </p>
                    <p className="text-[11px] text-faint">
                      {o.daysLeft < 0 ? "overdue" : o.daysLeft === 0 ? "today" : `in ${o.daysLeft}d`}
                    </p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <div>
            <CardTitle>Recent activity</CardTitle>
            <CardDescription>Every recorded change across incidents and actions.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="pt-2">
          {data.activity.length === 0 ? (
            <p className="text-xs italic text-muted">No activity yet.</p>
          ) : (
            <ol className="space-y-2.5">
              {data.activity.map((a) => (
                <li key={a.id} className="flex items-baseline gap-2 text-sm">
                  <span className="w-40 shrink-0 text-[11px] text-faint">{formatRelative(a.createdAt)}</span>
                  <span className="font-medium">{a.actor}</span>
                  <span className="min-w-0 flex-1 text-muted">
                    {a.incidentCode ? `[${a.incidentCode}] ` : ""}
                    {a.action}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

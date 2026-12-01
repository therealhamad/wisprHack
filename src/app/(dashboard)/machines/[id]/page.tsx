import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/ui/page";
import { Card, CardContent, CardDescription, CardHeader, CardKicker, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Badge } from "@/components/ui/badge";
import { Table, Th, Td, Tr } from "@/components/ui/table";
import { getMachine } from "@/services/machine-service";
import { db } from "@/lib/db";
import { remainingQuantity } from "@/services/production-service";
import { formatDate, formatQty } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function MachineDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const machine = await getMachine(id);
  if (!machine) notFound();

  const activeOrders = machine.productionOrders.filter((o) =>
    ["PLANNED", "IN_PROGRESS", "ON_HOLD", "AT_RISK"].includes(o.status),
  );
  const machineIncidents = await db.incident.findMany({
    where: { machineId: machine.id },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  return (
    <div>
      <Link href="/machines" className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-foreground">
        <ArrowLeft size={13} /> All machines
      </Link>

      <PageHeader
        kicker={`Machine · ${machine.category}`}
        title={`${machine.code} — ${machine.name}`}
        description={machine.location ?? undefined}
        actions={<StatusBadge status={machine.status} />}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <div>
                <CardKicker>Workload</CardKicker>
                <CardTitle>Assigned production orders</CardTitle>
                <CardDescription>Active orders currently scheduled on this machine.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              {activeOrders.length === 0 ? (
                <EmptyState title="No active orders" description="This machine has no scheduled work right now." className="border-0 bg-transparent py-6" />
              ) : (
                <Table>
                  <thead>
                    <tr>
                      <Th>Order</Th>
                      <Th>Customer</Th>
                      <Th>Remaining</Th>
                      <Th>Deadline</Th>
                      <Th>Status</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeOrders.map((o) => (
                      <Tr key={o.id}>
                        <Td>
                          <p className="font-mono text-[13px] font-semibold">{o.orderNumber}</p>
                          <p className="text-xs text-muted">{o.productName}</p>
                        </Td>
                        <Td className="text-xs">{o.customerName ?? "—"}</Td>
                        <Td className="font-mono text-xs">
                          {formatQty(remainingQuantity(o))} / {formatQty(o.targetQuantity)}
                        </Td>
                        <Td className="text-xs">{formatDate(o.deadline)}</Td>
                        <Td><StatusBadge status={o.status} /></Td>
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
                <CardKicker>History</CardKicker>
                <CardTitle>Incidents involving this machine</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 pt-3">
              {machineIncidents.length === 0 ? (
                <p className="text-xs italic text-muted">No incidents recorded for this machine.</p>
              ) : (
                machineIncidents.map((i) => (
                  <Link
                    key={i.id}
                    href={`/incidents/${i.id}`}
                    className="flex items-center gap-2.5 rounded-md border border-line bg-surface-sunken px-3 py-2 text-sm transition-colors hover:border-accent/40"
                  >
                    <span className="font-mono text-[12px] font-semibold text-accent">{i.code}</span>
                    <span className="min-w-0 flex-1 truncate">{i.title}</span>
                    <StatusBadge status={i.status} />
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardKicker>Profile</CardKicker>
                <CardTitle>Machine record</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs text-muted">
              <div className="flex justify-between gap-2">
                <span>Category</span>
                <span className="font-medium text-foreground">{machine.category}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Location</span>
                <span className="text-foreground">{machine.location ?? "—"}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Last maintenance</span>
                <span className="text-foreground">{formatDate(machine.lastMaintenanceAt)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Next service due</span>
                <span className="text-foreground">{formatDate(machine.nextMaintenanceDue)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Active order load</span>
                <span className="font-mono text-foreground">{activeOrders.length}</span>
              </div>
              {machine.capacityNote ? (
                <div className="mt-2 rounded-md bg-surface-sunken px-3 py-2 text-[11px] leading-relaxed">
                  <Badge tone="neutral" className="mb-1">capacity note</Badge>
                  <p>{machine.capacityNote}</p>
                </div>
              ) : null}
              <p className="pt-1 text-[11px] text-faint">
                Machine status changes only through approved incident actions.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

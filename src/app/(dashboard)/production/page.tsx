export const dynamic = "force-dynamic";

import { PageHeader, EmptyState } from "@/components/ui/page";

import { StatusBadge } from "@/components/ui/status-badge";
import { Badge } from "@/components/ui/badge";
import { Table, Th, Td, Tr } from "@/components/ui/table";
import { listOrders, remainingQuantity, orderDeadlineRisk } from "@/services/production-service";
import { formatDate, formatQty } from "@/lib/utils";


export default async function ProductionPage() {
  const orders = await listOrders();

  return (
    <div>
      <PageHeader
        title="Production orders"
        description="All orders with live machine assignment, progress and material coverage."
      />
      {orders.length === 0 ? (
        <EmptyState title="No production orders" description="Seed the database to load demo orders." />
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-[0_1px_2px_rgba(28,25,23,0.05)]">
          <Table>
            <thead>
              <tr>
                <Th>Order</Th>
                <Th>Customer</Th>
                <Th>Progress</Th>
                <Th>Machine</Th>
                <Th>Deadline</Th>
                <Th>Material coverage</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const remaining = remainingQuantity(o);
                const risk = orderDeadlineRisk(o);
                const shortfalls = o.orderMaterials
                  .map((om) => {
                    const need = o.targetQuantity > 0 ? Math.ceil((om.requiredQuantity * remaining) / o.targetQuantity) : 0;
                    return { name: om.material.name, unit: om.material.unit, need, avail: om.material.availableQuantity };
                  })
                  .filter((s) => s.need > s.avail);
                return (
                  <Tr key={o.id}>
                    <Td>
                      <p className="font-mono text-[13px] font-semibold">{o.orderNumber}</p>
                      <p className="text-xs text-muted">{o.productName}</p>
                    </Td>
                    <Td className="text-xs">{o.customerName ?? "—"}</Td>
                    <Td className="text-xs">
                      {formatQty(o.completedQuantity)} / {formatQty(o.targetQuantity)}
                      <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-unknown-soft">
                        <div
                          className="h-full rounded-full bg-accent"
                          style={{ width: `${Math.min(100, (o.completedQuantity / Math.max(1, o.targetQuantity)) * 100)}%` }}
                        />
                      </div>
                    </Td>
                    <Td className="text-xs">
                      {o.machine ? (
                        <span>
                          {o.machine.code} <StatusBadge status={o.machine.status} />
                        </span>
                      ) : (
                        "unassigned"
                      )}
                    </Td>
                    <Td className="text-xs">
                      {formatDate(o.deadline)}
                      {remaining > 0 && risk === "at_risk" ? <Badge tone="danger" className="ml-1.5">at risk</Badge> : null}
                      {remaining > 0 && risk === "watch" ? <Badge tone="warn" className="ml-1.5">watch</Badge> : null}
                    </Td>
                    <Td className="text-xs">
                      {shortfalls.length === 0 ? (
                        <Badge tone="ok">covered</Badge>
                      ) : (
                        <div className="space-y-0.5">
                          {shortfalls.map((s) => (
                            <p key={s.name} className="text-danger">
                              {s.name}: needs {s.need} {s.unit}, has {s.avail}
                            </p>
                          ))}
                        </div>
                      )}
                    </Td>
                    <Td><StatusBadge status={o.status} /></Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </div>
      )}
    </div>
  );
}

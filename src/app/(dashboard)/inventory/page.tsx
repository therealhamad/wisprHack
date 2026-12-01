export const dynamic = "force-dynamic";

import { PageHeader, EmptyState } from "@/components/ui/page";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, Th, Td, Tr } from "@/components/ui/table";
import { listMaterials, isBelowReorderLevel, coverageRatio } from "@/services/inventory-service";
import { listOrders, remainingMaterialNeed, isOrderActive } from "@/services/production-service";


export default async function InventoryPage() {
  const [materials, orders] = await Promise.all([listMaterials(), listOrders()]);
  const activeOrders = orders.filter((o) => isOrderActive(o.status));

  return (
    <div>
      <PageHeader
        title="Inventory"
        description="Stock positions against reorder levels and the open demand of active orders."
      />
      {materials.length === 0 ? (
        <EmptyState title="No materials recorded" />
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-[0_1px_2px_rgba(28,25,23,0.05)]">
          <Table>
            <thead>
              <tr>
                <Th>Material</Th>
                <Th>Available</Th>
                <Th>Reorder level</Th>
                <Th>Open demand</Th>
                <Th>Lead time</Th>
                <Th>Position</Th>
              </tr>
            </thead>
            <tbody>
              {materials.map((m) => {
                const demand = activeOrders.reduce((sum, o) => {
                  const om = o.orderMaterials.find((x) => x.materialId === m.id);
                  if (!om) return sum;
                  return sum + remainingMaterialNeed(o, om.requiredQuantity);
                }, 0);
                const below = isBelowReorderLevel(m);
                const coverage = coverageRatio(m.availableQuantity, demand);
                return (
                  <Tr key={m.id}>
                    <Td>
                      <p className="font-mono text-[13px] font-semibold">{m.code}</p>
                      <p className="text-xs text-muted">{m.name}</p>
                    </Td>
                    <Td className="text-sm">{m.availableQuantity} {m.unit}</Td>
                    <Td className="text-sm">{m.reorderLevel} {m.unit}</Td>
                    <Td className="text-sm">{demand > 0 ? `${demand} ${m.unit}` : "—"}</Td>
                    <Td className="text-xs text-muted">{m.leadTimeDays != null ? `${m.leadTimeDays} days` : "—"}</Td>
                    <Td>
                      <div className="flex flex-wrap gap-1.5">
                        {below ? <Badge tone="danger">below reorder</Badge> : <Badge tone="ok">above reorder</Badge>}
                        {demand > 0 && coverage < 1 ? (
                          <Badge tone="warn">covers {Math.round(coverage * 100)}% of open demand</Badge>
                        ) : null}
                        {demand > 0 && coverage >= 1 ? <Badge tone="ok">covers open demand</Badge> : null}
                      </div>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </div>
      )}
      <Card className="mt-4">
        <CardContent className="pt-4 text-xs text-muted">
          Open demand is the remaining material need of all active orders, assuming proportional
          consumption of each order&apos;s bill of materials. Stock is never adjusted by the app except
          through explicit approved actions.
        </CardContent>
      </Card>
    </div>
  );
}

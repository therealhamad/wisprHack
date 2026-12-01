export const dynamic = "force-dynamic";

import { PageHeader, EmptyState } from "@/components/ui/page";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Badge } from "@/components/ui/badge";
import { listMachines, activeOrderLoad } from "@/services/machine-service";
import { formatDate } from "@/lib/utils";


export default async function MachinesPage() {
  const machines = await listMachines();

  return (
    <div>
      <PageHeader
        title="Machines"
        description="Machine states, current load and maintenance windows."
      />
      {machines.length === 0 ? (
        <EmptyState title="No machines recorded" />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {machines.map((m) => {
            const load = activeOrderLoad(m);
            const activeOrders = m.productionOrders.filter((o) =>
              ["PLANNED", "IN_PROGRESS", "ON_HOLD", "AT_RISK"].includes(o.status),
            );
            return (
              <Card key={m.id}>
                <CardContent className="pt-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[13px] font-semibold">
                        {m.code} <span className="font-sans font-medium text-foreground">— {m.name}</span>
                      </p>
                      <p className="text-xs text-muted">
                        {m.category} · {m.location ?? "location unknown"}
                      </p>
                    </div>
                    <StatusBadge status={m.status} />
                  </div>
                  <div className="mt-3 space-y-1.5 text-xs text-muted">
                    <p>
                      Active orders: <span className="font-medium text-foreground">{load}</span>
                      {load > 0 ? ` (${activeOrders.map((o) => o.orderNumber).join(", ")})` : ""}
                    </p>
                    <p>Last maintenance: {formatDate(m.lastMaintenanceAt)}</p>
                    <p>Next due: {formatDate(m.nextMaintenanceDue)}</p>
                    {m.capacityNote ? (
                      <p className="rounded-md bg-unknown-soft px-2 py-1.5 text-[11px]">{m.capacityNote}</p>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      <p className="mt-4 text-[11px] text-faint">
        Machine status changes only through approved incident actions — they are never edited directly here.
      </p>
      <div className="hidden"><Badge tone="neutral">.</Badge></div>
    </div>
  );
}

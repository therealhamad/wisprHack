/** Aggregated metrics and lists for the operations dashboard. */
import { db } from "@/lib/db";
import { isMachineAvailable } from "@/services/machine-service";
import { isOrderActive, remainingQuantity } from "@/services/production-service";
import { isBelowReorderLevel } from "@/services/inventory-service";
import { daysUntil } from "@/lib/utils";

export interface DashboardData {
  activeOrders: number;
  ordersAtRisk: number;
  activeIncidents: number;
  criticalIncidents: number;
  machinesAvailable: number;
  machinesTotal: number;
  pendingApprovals: number;
  upcomingDeadlines: { orderNumber: string; productName: string; deadline: Date; daysLeft: number; remaining: number; status: string }[];
  recentIncidents: {
    id: string;
    code: string;
    title: string;
    category: string;
    status: string;
    priority: string;
    createdAt: Date;
    machineCode: string | null;
  }[];
  alerts: { severity: "high" | "medium"; text: string; href: string }[];
  activity: { id: string; actor: string; action: string; createdAt: Date; incidentCode: string | null }[];
}

export async function getDashboardData(): Promise<DashboardData> {
  const [orders, incidents, machines, materials, actions, activity] = await Promise.all([
    db.productionOrder.findMany({ include: { machine: { select: { code: true, status: true } } }, orderBy: { deadline: "asc" } }),
    db.incident.findMany({
      include: { machine: { select: { code: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.machine.findMany(),
    db.material.findMany(),
    db.recommendedAction.findMany({ where: { approvalStatus: "PENDING" } }),
    db.activityLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 12,
      include: { incident: { select: { code: true } } },
    }),
  ]);

  const activeOrders = orders.filter((o) => isOrderActive(o.status));
  const openIncidents = incidents.filter((i) => i.status !== "RESOLVED");

  const ordersAtRisk = activeOrders.filter((o) => {
    if (o.status === "AT_RISK" || o.status === "ON_HOLD") return true;
    if (o.machine && !isMachineAvailable(o.machine.status)) return true;
    const days = daysUntil(o.deadline);
    return remainingQuantity(o) > 0 && days <= 3;
  });

  const alerts: DashboardData["alerts"] = [];
  for (const i of openIncidents) {
    if (i.priority === "CRITICAL" || i.priority === "HIGH") {
      alerts.push({
        severity: "high",
        text: `${i.code} (${i.priority.toLowerCase()}): ${i.title}`,
        href: `/incidents/${i.id}`,
      });
    }
  }
  for (const m of materials) {
    if (isBelowReorderLevel(m)) {
      alerts.push({
        severity: "medium",
        text: `${m.code} ${m.name} below reorder level (${m.availableQuantity} ${m.unit} / ${m.reorderLevel} ${m.unit})`,
        href: "/inventory",
      });
    }
  }

  return {
    activeOrders: activeOrders.length,
    ordersAtRisk: ordersAtRisk.length,
    activeIncidents: openIncidents.length,
    criticalIncidents: openIncidents.filter((i) => i.priority === "CRITICAL").length,
    machinesAvailable: machines.filter((m) => isMachineAvailable(m.status)).length,
    machinesTotal: machines.filter((m) => m.status !== "RETIRED").length,
    pendingApprovals: actions.length,
    upcomingDeadlines: activeOrders
      .filter((o) => remainingQuantity(o) > 0)
      .slice(0, 5)
      .map((o) => ({
        orderNumber: o.orderNumber,
        productName: o.productName,
        deadline: o.deadline,
        daysLeft: daysUntil(o.deadline),
        remaining: remainingQuantity(o),
        status: o.status,
      })),
    recentIncidents: incidents.slice(0, 5).map((i) => ({
      id: i.id,
      code: i.code,
      title: i.title,
      category: i.category,
      status: i.status,
      priority: i.priority,
      createdAt: i.createdAt,
      machineCode: i.machine?.code ?? null,
    })),
    alerts: alerts.slice(0, 6),
    activity: activity.map((a) => ({
      id: a.id,
      actor: a.actor,
      action: a.action,
      createdAt: a.createdAt,
      incidentCode: a.incident?.code ?? null,
    })),
  };
}

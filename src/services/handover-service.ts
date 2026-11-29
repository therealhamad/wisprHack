/**
 * Shift handover: builds a summary strictly from stored records.
 * Nothing is invented — every line traces to an incident, order, machine,
 * material or pending action.
 */
import { db } from "@/lib/db";
import { isMachineAvailable } from "@/services/machine-service";
import { isOrderActive, remainingQuantity } from "@/services/production-service";
import { isBelowReorderLevel } from "@/services/inventory-service";
import { daysUntil, formatDate } from "@/lib/utils";

export interface HandoverData {
  unresolvedIncidents: {
    code: string;
    title: string;
    status: string;
    priority: string;
    category: string;
    machineCode: string | null;
    pendingActions: number;
    latestUpdate: string;
  }[];
  ordersAtRisk: {
    orderNumber: string;
    productName: string;
    status: string;
    remaining: number;
    deadline: string;
    daysLeft: number;
    machineCode: string | null;
    linkedIncidentCodes: string[];
  }[];
  machinesNotAvailable: {
    code: string;
    name: string;
    status: string;
    note: string;
  }[];
  materialsBelowReorder: {
    code: string;
    name: string;
    available: number;
    unit: string;
    reorderLevel: number;
  }[];
  pendingActions: {
    incidentCode: string;
    title: string;
    department: string | null;
    priority: string;
  }[];
  generatedAt: string;
}

export async function buildHandoverData(): Promise<HandoverData> {
  const [incidents, orders, machines, materials, pendingActions] = await Promise.all([
    db.incident.findMany({
      where: { status: { not: "RESOLVED" } },
      include: {
        machine: { select: { code: true } },
        actions: { where: { approvalStatus: "PENDING" }, select: { id: true } },
        activity: { orderBy: { createdAt: "desc" }, take: 1 },
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    }),
    db.productionOrder.findMany({ include: { machine: { select: { code: true, status: true } }, incidentLinks: { include: { incident: { select: { code: true } } } } }, orderBy: { deadline: "asc" } }),
    db.machine.findMany({ orderBy: { code: "asc" } }),
    db.material.findMany({ orderBy: { code: "asc" } }),
    db.recommendedAction.findMany({
      where: { approvalStatus: "PENDING" },
      include: { incident: { select: { code: true } } },
      orderBy: [{ priority: "desc" }],
    }),
  ]);

  const unresolvedIncidents = incidents.map((i) => ({
    code: i.code,
    title: i.title,
    status: i.status,
    priority: i.priority,
    category: i.category,
    machineCode: i.machine?.code ?? null,
    pendingActions: i.actions.length,
    latestUpdate:
      i.activity[0] != null
        ? `${i.activity[0].actor}: ${i.activity[0].action}`
        : "No activity recorded yet.",
  }));

  const ordersAtRisk = orders
    .filter((o) => isOrderActive(o.status))
    .map((o) => {
      const remaining = remainingQuantity(o);
      const days = daysUntil(o.deadline);
      const machineDown = o.machine && !isMachineAvailable(o.machine.status);
      const flagged = o.status === "AT_RISK" || o.status === "ON_HOLD";
      const tight = remaining > 0 && days <= 7;
      if (!flagged && !machineDown && !tight) return null;
      return {
        orderNumber: o.orderNumber,
        productName: o.productName,
        status: o.status,
        remaining,
        deadline: formatDate(o.deadline),
        daysLeft: Number.isFinite(days) ? days : -1,
        machineCode: o.machine?.code ?? null,
        linkedIncidentCodes: o.incidentLinks.map((l) => l.incident.code),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const machinesNotAvailable = machines
    .filter((m) => !isMachineAvailable(m.status) && m.status !== "RETIRED")
    .map((m) => ({
      code: m.code,
      name: m.name,
      status: m.status,
      note: m.capacityNote ?? "—",
    }));

  const materialsBelowReorder = materials
    .filter((m) => isBelowReorderLevel(m))
    .map((m) => ({
      code: m.code,
      name: m.name,
      available: m.availableQuantity,
      unit: m.unit,
      reorderLevel: m.reorderLevel,
    }));

  return {
    unresolvedIncidents,
    ordersAtRisk,
    machinesNotAvailable,
    materialsBelowReorder,
    pendingActions: pendingActions.map((a) => ({
      incidentCode: a.incident?.code ?? "—",
      title: a.title,
      department: a.department,
      priority: a.priority,
    })),
    generatedAt: new Date().toISOString(),
  };
}

/** Plain-text summary for copy/paste into WhatsApp / email. */
export function renderHandoverText(data: HandoverData, shiftLabel = "A → B shift"): string {
  const lines: string[] = [];
  lines.push(`SHIFT HANDOVER — ${shiftLabel} — ${formatDate(data.generatedAt)}`);
  lines.push("");

  lines.push("UNRESOLVED INCIDENTS");
  if (data.unresolvedIncidents.length === 0) {
    lines.push("- None. All incidents resolved.");
  } else {
    for (const i of data.unresolvedIncidents) {
      lines.push(
        `- ${i.code} [${i.priority}] ${i.title} — status: ${i.status.toLowerCase()}${i.machineCode ? `, machine ${i.machineCode}` : ""}${i.pendingActions > 0 ? `, ${i.pendingActions} action(s) awaiting approval` : ""}`,
      );
      lines.push(`  last update: ${i.latestUpdate}`);
    }
  }
  lines.push("");

  lines.push("ORDERS AT RISK");
  if (data.ordersAtRisk.length === 0) {
    lines.push("- None flagged.");
  } else {
    for (const o of data.ordersAtRisk) {
      lines.push(
        `- ${o.orderNumber} ${o.productName}: ${o.remaining} units remaining, deadline ${o.deadline} (${o.daysLeft < 0 ? "overdue" : `${o.daysLeft}d`}), machine ${o.machineCode ?? "unassigned"}, status ${o.status.toLowerCase()}${o.linkedIncidentCodes.length ? `, incidents ${o.linkedIncidentCodes.join(", ")}` : ""}`,
      );
    }
  }
  lines.push("");

  lines.push("MACHINES NOT AVAILABLE");
  if (data.machinesNotAvailable.length === 0) {
    lines.push("- All machines operational or idle.");
  } else {
    for (const m of data.machinesNotAvailable) {
      lines.push(`- ${m.code} ${m.name}: ${m.status.replace(/_/g, " ").toLowerCase()} (${m.note})`);
    }
  }
  lines.push("");

  lines.push("MATERIALS BELOW REORDER LEVEL");
  if (data.materialsBelowReorder.length === 0) {
    lines.push("- None.");
  } else {
    for (const m of data.materialsBelowReorder) {
      lines.push(`- ${m.code} ${m.name}: ${m.available} ${m.unit} in stock (reorder at ${m.reorderLevel} ${m.unit})`);
    }
  }
  lines.push("");

  lines.push("ACTIONS AWAITING APPROVAL");
  if (data.pendingActions.length === 0) {
    lines.push("- None.");
  } else {
    for (const a of data.pendingActions) {
      lines.push(`- [${a.incidentCode}] ${a.title} (${(a.department ?? "unassigned").toLowerCase()}, ${a.priority.toLowerCase()} priority)`);
    }
  }

  return lines.join("\n");
}

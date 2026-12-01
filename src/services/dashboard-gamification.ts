import { db } from "@/lib/db";

// ---------------------------------------------------------------------------
// Gamification data (all derived from existing records — nothing invented)
// ---------------------------------------------------------------------------

export interface ObjectiveItem {
  actionId: string;
  incidentId: string;
  incidentCode: string;
  title: string;
  actionTitle: string;
  department: string | null;
  priority: string;
  approvalStatus: string;
  executionStatus: string;
  machineCode: string | null;
  orderNumbers: string[];
  /** Deterministic progress: fraction of linked order quantity completed. */
  progressNote: string | null;
}

export async function getObjectives(): Promise<ObjectiveItem[]> {
  const actions = await db.recommendedAction.findMany({
    where: { approvalStatus: { in: ["PENDING", "APPROVED"] }, executionStatus: { not: "COMPLETED" } },
    include: {
      incident: {
        include: {
          machine: { select: { code: true } },
          affectedOrders: {
            include: { order: { select: { orderNumber: true, targetQuantity: true, completedQuantity: true } } },
          },
        },
      },
    },
    orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
    take: 8,
  });

  return actions.map((a) => {
    const orders = a.incident.affectedOrders.map((l) => l.order);
    let progressNote: string | null = null;
    if (orders.length > 0) {
      const totalTarget = orders.reduce((s, o) => s + o.targetQuantity, 0);
      const totalDone = orders.reduce((s, o) => s + o.completedQuantity, 0);
      if (totalTarget > 0) {
        progressNote = `${Math.round((totalDone / totalTarget) * 100)}% of linked order quantity complete`;
      }
    }
    return {
      actionId: a.id,
      incidentId: a.incidentId,
      incidentCode: a.incident.code,
      title: a.incident.title,
      actionTitle: a.title,
      department: a.department,
      priority: a.priority,
      approvalStatus: a.approvalStatus,
      executionStatus: a.executionStatus,
      machineCode: a.incident.machine?.code ?? null,
      orderNumbers: orders.map((o) => o.orderNumber),
      progressNote,
    };
  });
}

export interface HeatmapCell {
  date: string; // yyyy-mm-dd
  resolved: number;
  reported: number;
}

/** Daily incident reported/resolved counts for the last `weeks` weeks. */
export async function getIncidentHeatmap(weeks = 8): Promise<HeatmapCell[]> {
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - (weeks * 7 - 1));

  const incidents = await db.incident.findMany({
    where: { OR: [{ createdAt: { gte: since } }, { resolvedAt: { gte: since } }] },
    select: { createdAt: true, resolvedAt: true },
  });

  const byDay = new Map<string, HeatmapCell>();
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(since);
    d.setDate(since.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    byDay.set(key, { date: key, resolved: 0, reported: 0 });
  }
  for (const inc of incidents) {
    const createdKey = inc.createdAt.toISOString().slice(0, 10);
    const cell = byDay.get(createdKey);
    if (cell) cell.reported += 1;
    if (inc.resolvedAt) {
      const resolvedKey = inc.resolvedAt.toISOString().slice(0, 10);
      const rCell = byDay.get(resolvedKey);
      if (rCell) rCell.resolved += 1;
    }
  }
  return [...byDay.values()];
}

export interface IncidentFlowPoint {
  date: string;
  label: string;
  reported: number;
  resolved: number;
}

/** Last `days` days of reported vs resolved incidents (chart data). */
export async function getIncidentFlow(days = 14): Promise<IncidentFlowPoint[]> {
  const cells = await getIncidentHeatmap(Math.max(2, Math.ceil(days / 7)));
  return cells.slice(-days).map((c) => ({
    date: c.date,
    label: new Date(`${c.date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
    reported: c.reported,
    resolved: c.resolved,
  }));
}

export interface OpenIncidentsByMachine {
  machineId: string;
  count: number;
  codes: string[];
}

export async function getOpenIncidentsByMachine(): Promise<Map<string, OpenIncidentsByMachine>> {
  const incidents = await db.incident.findMany({
    where: { status: { not: "RESOLVED" }, machineId: { not: null } },
    select: { machineId: true, code: true },
  });
  const map = new Map<string, OpenIncidentsByMachine>();
  for (const i of incidents) {
    if (!i.machineId) continue;
    const entry = map.get(i.machineId) ?? { machineId: i.machineId, count: 0, codes: [] };
    entry.count += 1;
    entry.codes.push(i.code);
    map.set(i.machineId, entry);
  }
  return map;
}

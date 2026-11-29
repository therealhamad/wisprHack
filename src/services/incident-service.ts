/**
 * Incident lifecycle: creation from a reviewed draft, listing/filtering,
 * detail assembly (with live impact analysis) and guarded status transitions.
 */
import { db } from "@/lib/db";
import {
  canTransitionIncidentStatus,
  INCIDENT_STATUSES,
  PRIORITIES,
  type IncidentCategory,
  type IncidentStatus,
  type Priority,
} from "@/config/domain";
import type {
  ExtractedIncident,
  IncidentDraft,
  ImpactAssessment,
} from "@/types/domain";
import { listMachines } from "@/services/machine-service";
import { listOrders, type OrderWithDetails } from "@/services/production-service";
import { listMaterials } from "@/services/inventory-service";
import { resolveMachine, resolveOrders, resolveMaterial } from "@/services/entity-resolution";
import { analyseImpact } from "@/services/impact-analysis";
import {
  generateActionSpecs,
  persistRecommendations,
  defaultAssigneeForDepartment,
} from "@/services/action-service";

// ---------------------------------------------------------------------------
// Draft preparation (extraction + resolution, before anything is saved)
// ---------------------------------------------------------------------------

export interface PrepareDraftResult {
  draft: IncidentDraft;
  degraded: boolean;
  extractionError?: string;
}

export async function prepareIncidentDraft(originalUpdate: string): Promise<PrepareDraftResult> {
  const { extractIncident } = await import("@/lib/ai/provider");
  const { incident: extraction, degraded, error } = await extractIncident(originalUpdate);

  const [machines, orders, materials] = await Promise.all([
    listMachines(),
    listOrders(),
    listMaterials(),
  ]);

  const machineResolution = extraction.machineRef
    ? resolveMachine(`${extraction.machineRef} ${originalUpdate}`, machines)
    : resolveMachine(originalUpdate, machines);

  const orderResolutions = resolveOrders(
    `${originalUpdate} ${extraction.affectedOrderRefs.join(" ")}`,
    orders,
  );

  const materialResolution =
    extraction.category === "MATERIAL_SHORTAGE"
      ? resolveMaterial(originalUpdate, materials)
      : null;

  const suggestedOrderIds = orderResolutions
    .filter((r) => r.resolution.outcome === "unique")
    .map((r) => r.resolution.candidates[0].entity.id);

  const draft: IncidentDraft = {
    extraction,
    machineResolution: machineResolution ?? { candidates: [], outcome: "none" },
    orderResolutions,
    suggestedOrderIds,
    suggestedMachineId:
      machineResolution?.outcome === "unique" ? machineResolution.candidates[0].entity.id : null,
  };

  if (materialResolution?.outcome === "ambiguous") {
    draft.extraction.ambiguities.push(
      `Material reference matched several records: ${materialResolution.candidates.map((c) => c.entity.name).join("; ")}`,
    );
  }

  return { draft, degraded, extractionError: error };
}

// ---------------------------------------------------------------------------
// Creation
// ---------------------------------------------------------------------------

export interface CreateIncidentInput {
  originalUpdate: string;
  extraction: ExtractedIncident;
  machineId: string | null;
  orderLinks: { orderId: string; note: string | null }[];
  reportedById: string | null;
}

export class IncidentValidationError extends Error {}

function assertValidExtraction(extraction: ExtractedIncident) {
  if (!(PRIORITIES as readonly string[]).includes(extraction.urgency.level)) {
    throw new IncidentValidationError("Invalid priority level.");
  }
  if (!extraction.title.trim() || !extraction.description.trim()) {
    throw new IncidentValidationError("Title and description are required.");
  }
}

async function nextIncidentCode(): Promise<string> {
  const count = await db.incident.count();
  return `INC-${String(count + 1).padStart(4, "0")}`;
}

export async function createIncident(input: CreateIncidentInput) {
  assertValidExtraction(input.extraction);

  if (input.machineId) {
    const machine = await db.machine.findUnique({ where: { id: input.machineId } });
    if (!machine) throw new IncidentValidationError("Selected machine does not exist.");
  }
  for (const link of input.orderLinks) {
    const order = await db.productionOrder.findUnique({ where: { id: link.orderId } });
    if (!order) throw new IncidentValidationError("Selected production order does not exist.");
  }

  const code = await nextIncidentCode();
  const incident = await db.incident.create({
    data: {
      code,
      title: input.extraction.title.trim(),
      category: input.extraction.category,
      description: input.extraction.description.trim(),
      originalUpdate: input.originalUpdate,
      extractedJson: JSON.stringify(input.extraction),
      priority: input.extraction.urgency.level,
      status: "NEW",
      reportedCause: input.extraction.cause,
      urgencyReason: input.extraction.urgency.reason,
      affectedQty: input.extraction.affectedQty,
      machineId: input.machineId,
      reportedById: input.reportedById,
      factoryId: (await db.factory.findFirstOrThrow()).id,
      affectedOrders: {
        create: input.orderLinks.map((l) => ({ orderId: l.orderId, note: l.note })),
      },
      activity: {
        create: {
          actor: input.reportedById ? "Supervisor" : "Unknown",
          action: "Incident reported via dictated update",
          newState: "NEW",
        },
      },
    },
    include: { machine: true, reportedBy: true },
  });

  // Generate recommendations from live impact analysis.
  const impact = await computeImpactForIncident(incident.id);
  const specs = generateActionSpecs(impact, incident.title);
  const withAssignees = await Promise.all(
    specs.map(async (s) => ({
      ...s,
      incidentId: incident.id,
      assigneeId: await defaultAssigneeForDepartment(s.department),
    })),
  );
  await persistRecommendations(withAssignees);

  await db.activityLog.create({
    data: {
      incidentId: incident.id,
      actor: "System",
      action: `Generated ${withAssignees.length} recommended action${withAssignees.length === 1 ? "" : "s"}`,
      newState: "PENDING",
    },
  });

  return incident;
}

// ---------------------------------------------------------------------------
// Query + detail
// ---------------------------------------------------------------------------

export interface IncidentFilters {
  category?: IncidentCategory;
  status?: IncidentStatus;
  priority?: Priority;
  sort?: "newest" | "priority" | "deadline";
}

export async function listIncidents(filters: IncidentFilters = {}) {
  const where = {
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.priority ? { priority: filters.priority } : {}),
  };
  const orderBy =
    filters.sort === "priority"
      ? [{ priority: "desc" as const }, { createdAt: "desc" as const }]
      : { createdAt: "desc" as const };
  return db.incident.findMany({
    where,
    orderBy,
    include: {
      machine: { select: { code: true, name: true } },
      reportedBy: { select: { name: true } },
      affectedOrders: { include: { order: { select: { orderNumber: true, productName: true, deadline: true } } } },
      actions: { select: { approvalStatus: true, executionStatus: true } },
      _count: { select: { actions: true } },
    },
  });
}

export async function getIncidentRow(id: string) {
  return db.incident.findUnique({
    where: { id },
    include: {
      machine: true,
      reportedBy: true,
      affectedOrders: { include: { order: true } },
      actions: { include: { assignee: true }, orderBy: { createdAt: "asc" } },
      activity: { orderBy: { createdAt: "asc" } },
    },
  });
}

/** Live impact analysis for a saved incident (always recomputed from records). */
export async function computeImpactForIncident(incidentId: string): Promise<ImpactAssessment> {
  const incident = await db.incident.findUniqueOrThrow({
    where: { id: incidentId },
    include: { machine: true, affectedOrders: true },
  });
  const [machines, allOrders] = await Promise.all([listMachines(), listOrders()]);

  const linkedOrders: { order: OrderWithDetails; note: string | null }[] = incident.affectedOrders.map((l) => {
    const order = allOrders.find((o) => o.id === l.orderId);
    return order ? { order, note: l.note } : null;
  }).filter((x): x is { order: OrderWithDetails; note: string | null } => x !== null);

  const extracted = incident.extractedJson
    ? (safeParse<ExtractedIncident>(incident.extractedJson) ?? null)
    : null;

  // For material shortages, resolve the material to attach its record.
  let material: { id: string } | null = null;
  if (incident.category === "MATERIAL_SHORTAGE") {
    const materials = await listMaterials();
    const resolution = resolveMaterial(
      `${incident.title} ${incident.description} ${incident.originalUpdate}`,
      materials,
    );
    if (resolution && resolution.outcome === "unique") {
      material = { id: resolution.candidates[0].entity.id };
    } else if (resolution && resolution.candidates.length > 0) {
      material = { id: resolution.candidates[0].entity.id };
    }
  }

  return analyseImpact({
    category: incident.category as IncidentCategory,
    machine: incident.machine,
    machineReportedDown: extracted?.category === "MACHINE_BREAKDOWN" && Boolean(extracted.machineRef),
    linkedOrders,
    material,
    allMachines: machines,
    allOrders,
  });
}

function safeParse<T>(json: string): T | null {
  try {
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Status transitions
// ---------------------------------------------------------------------------

export async function changeIncidentStatus(
  incidentId: string,
  newStatus: IncidentStatus,
  actor: string,
  options?: { resolutionNotes?: string },
): Promise<{ ok: boolean; error?: string }> {
  const incident = await db.incident.findUnique({ where: { id: incidentId } });
  if (!incident) return { ok: false, error: "Incident not found." };
  if (!(INCIDENT_STATUSES as readonly string[]).includes(newStatus)) {
    return { ok: false, error: "Unknown status." };
  }
  const allowed = (INCIDENT_STATUSES as readonly string[]).includes(newStatus);
  if (!allowed) {
    return { ok: false, error: "Unknown status." };
  }
  if (!canTransitionIncidentStatus(incident.status as IncidentStatus, newStatus)) {
    return { ok: false, error: `Cannot move from ${incident.status} to ${newStatus}.` };
  }
  if (newStatus === "RESOLVED" && !options?.resolutionNotes?.trim()) {
    return { ok: false, error: "Resolution notes are required to resolve an incident." };
  }

  await db.$transaction(async (tx) => {
    await tx.incident.update({
      where: { id: incident.id },
      data: {
        status: newStatus,
        ...(newStatus === "RESOLVED"
          ? { resolvedAt: new Date(), resolutionNotes: options?.resolutionNotes?.trim() }
          : {}),
      },
    });
    await tx.activityLog.create({
      data: {
        incidentId: incident.id,
        actor,
        action: `Status changed to ${newStatus.replace(/_/g, " ").toLowerCase()}`,
        previousState: incident.status,
        newState: newStatus,
      },
    });
  });
  return { ok: true };
}

export async function listEmployees() {
  return db.employee.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
}

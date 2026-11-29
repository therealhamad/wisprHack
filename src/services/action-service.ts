/**
 * Action recommendation engine and approval workflow.
 *
 * Recommendations are generated deterministically from the impact analysis.
 * Approval applies a real, auditable state change (effectType + payload);
 * rejection mutates nothing. Only PENDING actions can transition.
 */
import { db } from "@/lib/db";
import type { RecommendedAction, Incident, Machine } from "@/generated/prisma/client";
import {
  ACTION_EFFECT_TYPES,
  type ActionEffectType,
  type Department,
  type Priority,
} from "@/config/domain";
import type { ImpactAssessment, ActionEffectPayload } from "@/types/domain";
import { isMachineAvailable } from "@/services/machine-service";

export interface ActionSpec {
  title: string;
  description: string;
  reason: string;
  department: Department;
  priority: Priority;
  effectType: ActionEffectType;
  effectPayload: ActionEffectPayload;
}

/** Generate recommendations from a computed impact assessment. */
export function generateActionSpecs(
  impact: ImpactAssessment,
  incidentTitle: string,
): ActionSpec[] {
  const specs: ActionSpec[] = [];
  const affectedOrderIds = impact.affectedOrders.map((o) => o.orderId);
  const topPriority: Priority =
    impact.risks.some((r) => r.severity === "high") ? "HIGH" : "MEDIUM";

  if (impact.category === "MACHINE_BREAKDOWN" && impact.machine) {
    const machineAvailable = isMachineAvailable(impact.machine.status);
    specs.push({
      title: `Send maintenance to inspect ${impact.machine.code}`,
      description: `Raise a maintenance job for ${impact.machine.name} (${impact.machine.code}) and record the diagnosis before it returns to production.`,
      reason: impact.machineNote
        ? "Supervisor reported the machine stopped/failing; maintenance must confirm the fault."
        : "Machine incident reported; maintenance should verify condition.",
      department: "MAINTENANCE",
      priority: "HIGH",
      effectType: machineAvailable ? "SET_MACHINE_UNDER_MAINTENANCE" : "SET_MACHINE_DOWN",
      effectPayload: { machineId: impact.machine.id },
    });
  }

  if (affectedOrderIds.length > 0) {
    specs.push({
      title: "Flag affected production orders",
      description: `Mark ${affectedOrderIds.length} order${affectedOrderIds.length === 1 ? "" : "s"} (${impact.affectedOrders.map((o) => o.orderNumber).join(", ")}) as at risk so the schedule reflects the incident.`,
      reason: "Orders are linked to this incident and have remaining quantity with a live deadline.",
      department: "PRODUCTION",
      priority: topPriority,
      effectType: "FLAG_ORDER_AT_RISK",
      effectPayload: { orderIds: affectedOrderIds },
    });
  }

  // Reassignment suggestions: usable alternative + affected order still on the down machine
  const usableAlternatives = impact.alternativeMachines.filter((a) => a.usable);
  if (impact.category === "MACHINE_BREAKDOWN") {
    let reassignments = 0;
    for (const order of impact.affectedOrders) {
      if (reassignments >= 2) break;
      const alt = usableAlternatives.find(
        (a) => order.assignedMachine && a.machine.id !== order.assignedMachine.id,
      );
      if (alt && order.assignedMachine) {
        specs.push({
          title: `Reassign ${order.orderNumber} to ${alt.machine.code}`,
          description: `Move ${order.orderNumber} (${order.productName}, ${order.remainingQuantity} units remaining) from ${order.assignedMachine.code} to ${alt.machine.code}. ${alt.loadNote}.`,
          reason: `${alt.machine.code} is the available alternative ${alt.machine.category.toLowerCase()} machine; ${order.assignedMachine.code} is affected by this incident.`,
          department: "PRODUCTION",
          priority: order.deadlineRisk === "at_risk" ? "HIGH" : "MEDIUM",
          effectType: "REASSIGN_ORDER",
          effectPayload: { orderId: order.orderId, targetMachineId: alt.machine.id },
        });
        reassignments += 1;
      }
    }
  }

  if (impact.category === "MATERIAL_SHORTAGE") {
    const shortageMaterials = impact.materials.filter((m) => m.belowReorder);
    if (shortageMaterials.length > 0) {
      specs.push({
        title: `Raise procurement request for ${shortageMaterials.map((m) => m.name).join(", ")}`,
        description: `Purchase enough ${shortageMaterials.map((m) => m.name.toLowerCase()).join(" and ")} to cover open orders and restore the reorder level.`,
        reason: "Stock is below the reorder level while open orders still require the material.",
        department: "INVENTORY",
        priority: "HIGH",
        effectType: "LOG_NOTIFICATION",
        effectPayload: {
          message: `Procurement requested: ${shortageMaterials.map((m) => m.name).join(", ")}`,
        },
      });
    }
  }

  specs.push({
    title: "Notify production manager",
    description: `Send the production manager a summary of "${incidentTitle}" with the current impact assessment.`,
    reason: "The production manager owns delivery commitments and must sign off on the response.",
    department: "MANAGEMENT",
    priority: topPriority,
    effectType: "LOG_NOTIFICATION",
    effectPayload: { message: `Production manager notified about: ${incidentTitle}` },
  });

  return specs;
}

export interface GeneratedActionInput extends ActionSpec {
  incidentId: string;
  assigneeId: string | null;
}

/** Persist recommendation specs as PENDING actions (dedup by title). */
export async function persistRecommendations(specs: GeneratedActionInput[]): Promise<number> {
  const existing = await db.recommendedAction.findMany({
    where: { incidentId: specs[0]?.incidentId ?? "", approvalStatus: { in: ["PENDING", "APPROVED"] } },
    select: { title: true },
  });
  const existingTitles = new Set(existing.map((a) => a.title));
  let created = 0;
  for (const s of specs) {
    if (existingTitles.has(s.title)) continue;
    await db.recommendedAction.create({
      data: {
        incidentId: s.incidentId,
        title: s.title,
        description: s.description,
        reason: s.reason,
        department: s.department,
        priority: s.priority,
        approvalStatus: "PENDING",
        executionStatus: "OPEN",
        effectType: s.effectType,
        effectPayloadJson: JSON.stringify(s.effectPayload),
        assigneeId: s.assigneeId,
      },
    });
    created += 1;
  }
  return created;
}

export interface EffectResult {
  ok: boolean;
  summary: string;
}

/**
 * Apply the deterministic state change of an approved action.
 * Runs inside a transaction together with the approval update.
 */
export async function applyActionEffect(
  action: RecommendedAction,
  tx: Parameters<Parameters<typeof db.$transaction>[0]>[0],
): Promise<EffectResult> {
  if (!action.effectType || !(ACTION_EFFECT_TYPES as readonly string[]).includes(action.effectType)) {
    return { ok: true, summary: "No operational state change associated with this action." };
  }
  let payload: ActionEffectPayload = {};
  try {
    payload = action.effectPayloadJson ? (JSON.parse(action.effectPayloadJson) as ActionEffectPayload) : {};
  } catch {
    return { ok: false, summary: "Corrupted effect payload — action could not be applied." };
  }

  switch (action.effectType as ActionEffectType) {
    case "SET_MACHINE_UNDER_MAINTENANCE":
    case "SET_MACHINE_DOWN":
    case "SET_MACHINE_OPERATIONAL": {
      if (!payload.machineId) return { ok: false, summary: "Missing machine reference." };
      const machine = await tx.machine.findUnique({ where: { id: payload.machineId } });
      if (!machine) return { ok: false, summary: "Machine no longer exists." };
      const newStatus =
        action.effectType === "SET_MACHINE_UNDER_MAINTENANCE"
          ? "UNDER_MAINTENANCE"
          : action.effectType === "SET_MACHINE_DOWN"
            ? "DOWN"
            : "OPERATIONAL";
      await tx.machine.update({ where: { id: machine.id }, data: { status: newStatus } });
      return { ok: true, summary: `${machine.code} (${machine.name}) status → ${newStatus.replace(/_/g, " ").toLowerCase()}.` };
    }
    case "FLAG_ORDER_AT_RISK": {
      if (!payload.orderIds?.length) return { ok: false, summary: "Missing order references." };
      let flagged = 0;
      for (const orderId of payload.orderIds) {
        const order = await tx.productionOrder.findUnique({ where: { id: orderId } });
        if (!order) continue;
        if (!["PLANNED", "IN_PROGRESS"].includes(order.status)) continue; // don't downgrade finished/held orders
        await tx.productionOrder.update({ where: { id: orderId }, data: { status: "AT_RISK" } });
        flagged += 1;
      }
      return { ok: true, summary: `${flagged} order${flagged === 1 ? "" : "s"} flagged as at risk.` };
    }
    case "PUT_ORDER_ON_HOLD": {
      if (!payload.orderId) return { ok: false, summary: "Missing order reference." };
      const order = await tx.productionOrder.findUnique({ where: { id: payload.orderId } });
      if (!order) return { ok: false, summary: "Order no longer exists." };
      await tx.productionOrder.update({ where: { id: order.id }, data: { status: "ON_HOLD" } });
      return { ok: true, summary: `${order.orderNumber} put on hold.` };
    }
    case "RESUME_ORDER": {
      if (!payload.orderId) return { ok: false, summary: "Missing order reference." };
      const order = await tx.productionOrder.findUnique({ where: { id: payload.orderId } });
      if (!order) return { ok: false, summary: "Order no longer exists." };
      await tx.productionOrder.update({ where: { id: order.id }, data: { status: "IN_PROGRESS" } });
      return { ok: true, summary: `${order.orderNumber} resumed (IN_PROGRESS).` };
    }
    case "REASSIGN_ORDER": {
      if (!payload.orderId || !payload.targetMachineId) {
        return { ok: false, summary: "Missing order or target machine reference." };
      }
      const order = await tx.productionOrder.findUnique({ where: { id: payload.orderId } });
      const target = await tx.machine.findUnique({ where: { id: payload.targetMachineId } });
      if (!order || !target) return { ok: false, summary: "Order or target machine no longer exists." };
      if (!isMachineAvailable(target.status)) {
        return { ok: false, summary: `${target.code} is ${target.status.replace(/_/g, " ").toLowerCase()} and cannot take the order.` };
      }
      const previous = order.machineId;
      await tx.productionOrder.update({
        where: { id: order.id },
        data: { machineId: target.id },
      });
      return {
        ok: true,
        summary: `${order.orderNumber} reassigned${previous && previous !== target.id ? "" : ""} to ${target.code} (${target.name}).`,
      };
    }
    case "LOG_NOTIFICATION": {
      return { ok: true, summary: payload.message ?? "Notification recorded." };
    }
    default:
      return { ok: false, summary: "Unknown effect type." };
  }
}

export type ActionDecision = "APPROVED" | "REJECTED";

/**
 * Approve or reject a pending action. Approval applies the effect and logs
 * activity; rejection only records the decision.
 */
export async function decideAction(
  actionId: string,
  decision: ActionDecision,
  actor: string,
  edited?: { title?: string; description?: string; assigneeId?: string | null },
): Promise<{ ok: boolean; error?: string; effectSummary?: string }> {
  const action = await db.recommendedAction.findUnique({
    where: { id: actionId },
    include: { incident: true },
  });
  if (!action) return { ok: false, error: "Action not found." };
  if (action.approvalStatus !== "PENDING") {
    return { ok: false, error: `Action is already ${action.approvalStatus.toLowerCase()}.` };
  }

  if (decision === "REJECTED") {
    await db.$transaction(async (tx) => {
      await tx.recommendedAction.update({
        where: { id: action.id },
        data: { approvalStatus: "REJECTED", executionStatus: "CANCELLED" },
      });
      await tx.activityLog.create({
        data: {
          incidentId: action.incidentId,
          actor,
          action: `Rejected action: ${action.title}`,
          previousState: "PENDING",
          newState: "REJECTED",
        },
      });
    });
    return { ok: true };
  }

  // Approve: optionally apply edits first, then apply the effect atomically.
  try {
    const effectSummary = await db.$transaction(async (tx) => {
      await tx.recommendedAction.update({
        where: { id: action.id },
        data: {
          title: edited?.title ?? action.title,
          description: edited?.description ?? action.description,
          assigneeId: edited?.assigneeId !== undefined ? edited.assigneeId : action.assigneeId,
          approvalStatus: "APPROVED",
          approvedAt: new Date(),
        },
      });
      const refreshed = await tx.recommendedAction.findUniqueOrThrow({ where: { id: action.id } });
      const effect = await applyActionEffect(refreshed, tx);
      if (!effect.ok) {
        throw new Error(effect.summary);
      }
      await tx.activityLog.create({
        data: {
          incidentId: action.incidentId,
          actor,
          action: `Approved action: ${action.title} — ${effect.summary}`,
          previousState: "PENDING",
          newState: "APPROVED",
        },
      });
      return effect.summary;
    });
    return { ok: true, effectSummary };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to apply action.";
    return { ok: false, error: message };
  }
}

/** Mark an approved action completed (e.g. maintenance done). */
export async function completeAction(actionId: string, actor: string): Promise<{ ok: boolean; error?: string }> {
  const action = await db.recommendedAction.findUnique({ where: { id: actionId } });
  if (!action) return { ok: false, error: "Action not found." };
  if (action.approvalStatus !== "APPROVED") {
    return { ok: false, error: "Only approved actions can be completed." };
  }
  if (action.executionStatus === "COMPLETED") {
    return { ok: false, error: "Action is already completed." };
  }
  await db.$transaction(async (tx) => {
    await tx.recommendedAction.update({
      where: { id: action.id },
      data: { executionStatus: "COMPLETED", completedAt: new Date() },
    });
    await tx.activityLog.create({
      data: {
        incidentId: action.incidentId,
        actor,
        action: `Completed action: ${action.title}`,
        previousState: action.executionStatus,
        newState: "COMPLETED",
      },
    });
  });
  return { ok: true };
}

/** Department default assignee lookup for recommendations. */
export async function defaultAssigneeForDepartment(department: Department): Promise<string | null> {
  const employee = await db.employee.findFirst({
    where: { department, isActive: true },
    orderBy: { name: "asc" },
  });
  return employee?.id ?? null;
}

export type { Machine, Incident };

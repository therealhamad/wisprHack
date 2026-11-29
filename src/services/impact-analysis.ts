/**
 * Deterministic impact analysis: given an incident's category, resolved
 * entities and the live database, compute affected orders, alternative
 * machines, material coverage, deadline risks and consequences.
 *
 * Every value is labelled confirmed / derived / unknown — this module never
 * invents facts and never marks a potential risk as a confirmed outcome.
 */
import type { Machine, ProductionOrder } from "@/generated/prisma/client";
import type {
  AffectedOrderImpact,
  AlternativeMachine,
  ImpactAssessment,
  MaterialImpact,
  RiskItem,
} from "@/types/domain";
import type { IncidentCategory } from "@/config/domain";
import { isMachineAvailable, activeOrderLoad, type MachineWithOrders } from "@/services/machine-service";
import {
  isOrderActive,
  remainingMaterialNeed,
  remainingQuantity,
  deadlineRisk,
  type OrderWithDetails,
} from "@/services/production-service";
import { stockShortage, isBelowReorderLevel } from "@/services/inventory-service";
import { daysUntil, formatDate } from "@/lib/utils";

interface ImpactInput {
  category: IncidentCategory;
  machine: Machine | null;
  machineReportedDown: boolean;
  linkedOrders: { order: OrderWithDetails; note: string | null }[];
  material: { id: string } | null;
  allMachines: MachineWithOrders[];
  allOrders: OrderWithDetails[];
}

function buildOrderImpact(
  order: OrderWithDetails,
  linkNote: string | null,
): AffectedOrderImpact {
  const remaining = remainingQuantity(order);
  const days = daysUntil(order.deadline);
  const materialShortfalls = order.orderMaterials
    .map((om) => {
      const requiredForRemaining = remainingMaterialNeed(order, om.requiredQuantity);
      const shortfall = stockShortage(om.material.availableQuantity, requiredForRemaining);
      return {
        materialId: om.material.id,
        materialName: om.material.name,
        unit: om.material.unit,
        requiredForRemaining,
        available: om.material.availableQuantity,
        shortfall,
      };
    })
    .filter((s) => s.shortfall > 0);

  let risk = deadlineRisk(days, remaining);
  if (order.machine && !isMachineAvailable(order.machine.status) && remaining > 0) {
    risk = "at_risk";
  }

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    productName: order.productName,
    customerName: order.customerName,
    status: order.status,
    targetQuantity: order.targetQuantity,
    completedQuantity: order.completedQuantity,
    remainingQuantity: remaining,
    deadline: order.deadline.toISOString(),
    daysUntilDeadline: Number.isFinite(days) ? days : null,
    deadlineRisk: risk,
    assignedMachine: order.machine,
    linkNote,
    materialShortfalls,
  };
}

function machineAlternatives(input: ImpactInput): AlternativeMachine[] {
  if (!input.machine) return [];
  return input.allMachines
    .filter((m) => m.id !== input.machine!.id && m.category === input.machine!.category)
    .map((m) => {
      const load = activeOrderLoad(m);
      const usable = isMachineAvailable(m.status);
      const notes: string[] = [];
      if (!usable) notes.push(`currently ${m.status.replace(/_/g, " ").toLowerCase()}`);
      if (load > 0) notes.push(`already carrying ${load} active order${load === 1 ? "" : "s"}`);
      if (m.capacityNote) notes.push(m.capacityNote);
      return {
        machine: {
          id: m.id,
          code: m.code,
          name: m.name,
          category: m.category,
          status: m.status,
        },
        loadNote: notes.length > 0 ? notes.join("; ") : "no active orders",
        usable,
        usabilityNote: usable
          ? load > 0
            ? "available, but already loaded — reassignment needs scheduling"
            : "available now"
          : "not available",
      };
    });
}

function materialImpacts(input: ImpactInput): MaterialImpact[] {
  const out: MaterialImpact[] = [];
  const addMaterial = (m: {
    id: string;
    code: string;
    name: string;
    unit: string;
    availableQuantity: number;
    reorderLevel: number;
  }, note: string) => {
    if (out.some((x) => x.materialId === m.id)) return;
    out.push({
      materialId: m.id,
      code: m.code,
      name: m.name,
      unit: m.unit,
      available: m.availableQuantity,
      reorderLevel: m.reorderLevel,
      belowReorder: isBelowReorderLevel(m),
      note,
    });
  };

  if (input.material) {
    const mat = input.allOrders
      .flatMap((o) => o.orderMaterials)
      .find((om) => om.material.id === input.material!.id)?.material;
    if (mat) addMaterial(mat, "Referenced in the reported update.");
  }
  // Materials relevant to affected orders
  for (const linked of input.linkedOrders) {
    for (const om of linked.order.orderMaterials) {
      addMaterial(om.material, `Required by ${linked.order.orderNumber} (${linked.order.productName}).`);
    }
  }
  return out;
}

function buildRisks(input: ImpactInput, orders: AffectedOrderImpact[]): RiskItem[] {
  const risks: RiskItem[] = [];

  if (input.category === "MACHINE_BREAKDOWN" && input.machine) {
    const alternatives = input.allMachines.filter(
      (m) => m.id !== input.machine!.id && m.category === input.machine!.category,
    );
    const usable = alternatives.filter((m) => isMachineAvailable(m.status));
    if (usable.length === 0) {
      risks.push({
        severity: "high",
        statement: `No available alternative ${input.machine.category.toLowerCase()} machine to absorb the work.`,
        basis: `Machines of category “${input.machine.category}”: ${alternatives.map((m) => m.code).join(", ") || "none"} — none in an available state.`,
      });
    }
  }

  for (const o of orders) {
    if (o.remainingQuantity <= 0) continue;
    if (o.deadlineRisk === "at_risk") {
      risks.push({
        severity: "high",
        statement: `${o.orderNumber} (${o.productName}) has ${o.remainingQuantity} units remaining with a deadline ${formatDate(o.deadline)}.`,
        basis:
          o.assignedMachine && !isMachineAvailable(o.assignedMachine.status)
            ? `Assigned machine ${o.assignedMachine.code} is ${o.assignedMachine.status.replace(/_/g, " ").toLowerCase()}.`
            : `Deadline is in ${o.daysUntilDeadline} day(s) with ${o.remainingQuantity} units to produce.`,
      });
    } else if (o.deadlineRisk === "watch") {
      risks.push({
        severity: "medium",
        statement: `${o.orderNumber} deadline within a week (${formatDate(o.deadline)}) — monitor for slippage.`,
        basis: `${o.remainingQuantity} units remaining.`,
      });
    }
    for (const s of o.materialShortfalls) {
      risks.push({
        severity: s.shortfall / Math.max(1, s.requiredForRemaining) > 0.25 ? "high" : "medium",
        statement: `${s.materialName} shortfall of ${s.shortfall} ${s.unit} for ${o.orderNumber}'s remaining ${o.remainingQuantity} units.`,
        basis: `Needs ${s.requiredForRemaining} ${s.unit}, ${s.available} ${s.unit} in stock.`,
      });
    }
  }

  // Material-shortage incidents: explicit stock risk
  if (input.category === "MATERIAL_SHORTAGE" && input.material) {
    const relevant = orders.filter((o) => o.materialShortfalls.length > 0);
    for (const o of relevant) {
      for (const s of o.materialShortfalls) {
        risks.push({
          severity: "high",
          statement: `Potential production interruption on ${o.orderNumber}: ${s.materialName} covers only ${s.available} ${s.unit} of the ${s.requiredForRemaining} ${s.unit} needed.`,
          basis: "Live inventory vs remaining order requirement.",
        });
      }
    }
  }

  return risks;
}

export function analyseImpact(input: ImpactInput): ImpactAssessment {
  const activeLinked = input.linkedOrders.filter((l) => isOrderActive(l.order.status));

  // For a machine incident, orders assigned to that machine are affected even
  // if the supervisor only mentioned the machine.
  const affected: { order: OrderWithDetails; note: string | null }[] = [...activeLinked];
  if (input.machine) {
    for (const o of input.allOrders) {
      if (o.machineId === input.machine.id && isOrderActive(o.status) && !affected.some((a) => a.order.id === o.id)) {
        affected.push({ order: o, note: "Assigned to the affected machine." });
      }
    }
  }

  const orderImpacts = affected
    .map((a) => buildOrderImpact(a.order, a.note))
    .sort((a, b) => (a.daysUntilDeadline ?? 9999) - (b.daysUntilDeadline ?? 9999));

  const alternatives = machineAlternatives(input);
  const materials = materialImpacts(input);
  const risks = buildRisks(input, orderImpacts);

  const unknowns: string[] = [];
  if (!input.machine && input.category === "MACHINE_BREAKDOWN") {
    unknowns.push("No machine could be confidently identified from the update — confirm which machine is affected.");
  }
  if (input.category === "MACHINE_BREAKDOWN" && input.machine && !input.machineReportedDown) {
    unknowns.push("Current machine status comes from records; the update did not clearly confirm the machine has stopped.");
  }
  if (input.category === "MACHINE_BREAKDOWN" && input.machine) {
    unknowns.push("Estimated repair time is unknown — maintenance must confirm before the schedule can be re-planned.");
  }
  if (orderImpacts.length === 0) {
    unknowns.push("No active production order could be linked to this incident.");
  }
  for (const a of alternatives.filter((x) => x.usable && x.loadNote.includes("tooling"))) {
    unknowns.push(`${a.machine.code}: ${a.loadNote}`);
  }

  const consequences: string[] = [];
  if (orderImpacts.some((o) => o.deadlineRisk === "at_risk")) {
    consequences.push("Potential delivery delay on at least one order — customer communication may be needed.");
  }
  if (orderImpacts.some((o) => o.materialShortfalls.length > 0)) {
    consequences.push("Material replenishment may be required to complete remaining quantities.");
  }
  if (alternatives.some((a) => a.usable)) {
    consequences.push("Work could potentially be shifted to an alternative machine, subject to scheduling and tooling.");
  }
  if (input.category === "MACHINE_BREAKDOWN" && input.machine) {
    consequences.push(`Maintenance inspection needed on ${input.machine.code} before it can return to production.`);
  }

  return {
    category: input.category,
    machine: input.machine
      ? {
          id: input.machine.id,
          code: input.machine.code,
          name: input.machine.name,
          category: input.machine.category,
          status: input.machine.status,
          lastMaintenanceAt: input.machine.lastMaintenanceAt?.toISOString() ?? null,
          nextMaintenanceDue: input.machine.nextMaintenanceDue?.toISOString() ?? null,
        }
      : null,
    machineNote: input.machineReportedDown
      ? "Supervisor reported this machine stopped/failing."
      : null,
    affectedOrders: orderImpacts,
    alternativeMachines: alternatives,
    materials,
    risks,
    unknowns,
    consequences,
  };
}

/** Convenience: does an order reference list contain a given order? */
export function orderInList(order: ProductionOrder, ids: string[]): boolean {
  return ids.includes(order.id);
}

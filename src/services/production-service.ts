import { db } from "@/lib/db";
import type { Material, OrderMaterial, ProductionOrder } from "@/generated/prisma/client";

export interface OrderWithDetails extends ProductionOrder {
  machine: { id: string; code: string; name: string; status: string } | null;
  orderMaterials: (OrderMaterial & { material: Material })[];
}

export const ACTIVE_ORDER_STATUSES = ["PLANNED", "IN_PROGRESS", "ON_HOLD", "AT_RISK"] as const;

export async function listOrders(): Promise<OrderWithDetails[]> {
  return db.productionOrder.findMany({
    include: {
      machine: { select: { id: true, code: true, name: true, status: true } },
      orderMaterials: { include: { material: true } },
    },
    orderBy: { deadline: "asc" },
  });
}

export async function getOrder(id: string): Promise<OrderWithDetails | null> {
  return db.productionOrder.findUnique({
    where: { id },
    include: {
      machine: { select: { id: true, code: true, name: true, status: true } },
      orderMaterials: { include: { material: true } },
    },
  });
}

export function isOrderActive(status: string): boolean {
  return (ACTIVE_ORDER_STATUSES as readonly string[]).includes(status);
}

export function remainingQuantity(order: Pick<ProductionOrder, "targetQuantity" | "completedQuantity">): number {
  return Math.max(0, order.targetQuantity - order.completedQuantity);
}

/**
 * Remaining material need for an order, assuming proportional consumption:
 * requiredQuantity in the BOM is for the full target quantity.
 */
export function remainingMaterialNeed(
  order: Pick<ProductionOrder, "targetQuantity" | "completedQuantity">,
  requiredQuantity: number,
): number {
  if (order.targetQuantity <= 0) return 0;
  const fraction = remainingQuantity(order) / order.targetQuantity;
  return Math.ceil(requiredQuantity * fraction * 100) / 100;
}

/** Deadline risk bucket from days remaining and remaining work. */
export function deadlineRisk(
  daysUntilDeadline: number,
  remaining: number,
): "at_risk" | "watch" | "ok" | "unknown" {
  if (remaining <= 0) return "ok";
  if (!Number.isFinite(daysUntilDeadline)) return "unknown";
  if (daysUntilDeadline < 0) return "at_risk";
  if (daysUntilDeadline <= 3) return "at_risk";
  if (daysUntilDeadline <= 7) return "watch";
  return "ok";
}

/** Server-side deadline risk for an order (keeps Date.now() out of render). */
export function orderDeadlineRisk(order: OrderWithDetails): "at_risk" | "watch" | "ok" | "unknown" {
  const days = Math.round((order.deadline.getTime() - Date.now()) / (24 * 3600 * 1000));
  return deadlineRisk(days, remainingQuantity(order));
}

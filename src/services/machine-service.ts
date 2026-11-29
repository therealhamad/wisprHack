import { db } from "@/lib/db";
import { MACHINE_STATUSES, type MachineStatus } from "@/config/domain";
import type { Machine, ProductionOrder } from "@/generated/prisma/client";

export interface MachineWithOrders extends Machine {
  productionOrders: ProductionOrder[];
}

export async function listMachines(): Promise<MachineWithOrders[]> {
  return db.machine.findMany({
    include: { productionOrders: true },
    orderBy: { code: "asc" },
  });
}

export async function getMachine(id: string): Promise<MachineWithOrders | null> {
  return db.machine.findUnique({
    where: { id },
    include: { productionOrders: { orderBy: { deadline: "asc" } } },
  });
}

/** Machines that could take over work of `category`: not DOWN/RETIRED/UNDER_MAINTENANCE. */
export async function findAlternativeMachines(
  category: string,
  excludeMachineId: string,
): Promise<MachineWithOrders[]> {
  const usableStatuses: MachineStatus[] = ["OPERATIONAL", "IDLE"];
  const machines = await db.machine.findMany({
    where: {
      category,
      id: { not: excludeMachineId },
      status: { in: usableStatuses },
    },
    include: { productionOrders: true },
    orderBy: { code: "asc" },
  });
  return machines;
}

export function isActiveMachineStatus(status: string): boolean {
  return (MACHINE_STATUSES as readonly string[]).includes(status);
}

/** A machine can accept work only if it is OPERATIONAL or IDLE. */
export function isMachineAvailable(status: string): boolean {
  return status === "OPERATIONAL" || status === "IDLE";
}

/** Number of active (not finished) orders currently assigned to a machine. */
export function activeOrderLoad(machine: MachineWithOrders): number {
  return machine.productionOrders.filter((o) =>
    ["PLANNED", "IN_PROGRESS", "ON_HOLD", "AT_RISK"].includes(o.status),
  ).length;
}

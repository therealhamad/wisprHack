import { db } from "@/lib/db";
import type { Material } from "@/generated/prisma/client";

export async function listMaterials(): Promise<Material[]> {
  return db.material.findMany({ orderBy: { code: "asc" } });
}

export function isBelowReorderLevel(material: Pick<Material, "availableQuantity" | "reorderLevel">): boolean {
  return material.availableQuantity < material.reorderLevel;
}

/** Shortfall of stock vs the quantity needed (0 when covered). */
export function stockShortage(available: number, required: number): number {
  return Math.max(0, Math.ceil((required - available) * 100) / 100);
}

/** Coverage ratio (0..1+) of available stock against required quantity. */
export function coverageRatio(available: number, required: number): number {
  if (required <= 0) return 1;
  return Math.round((available / required) * 100) / 100;
}

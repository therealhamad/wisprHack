import { describe, it, expect } from "vitest";
import type { Machine, Material, ProductionOrder } from "@/generated/prisma/client";
import {
  extractMachineRefTexts,
  extractOrderHints,
  nextWeekday,
  resolveMachine,
  resolveMaterial,
  resolveOrders,
} from "@/services/entity-resolution";

function machine(partial: Partial<Machine>): Machine {
  return {
    id: partial.code ?? "M?",
    code: "M0",
    name: "Machine",
    category: "CNC Turning",
    status: "OPERATIONAL",
    location: null,
    capacityNote: null,
    lastMaintenanceAt: null,
    nextMaintenanceDue: null,
    factoryId: "f1",
    ...partial,
  } as Machine;
}

function order(partial: Partial<ProductionOrder>): ProductionOrder {
  return {
    id: partial.orderNumber ?? "PO-?",
    orderNumber: "PO-0000",
    productName: "Widget",
    customerName: null,
    targetQuantity: 1000,
    completedQuantity: 0,
    plannedStart: new Date("2026-01-01"),
    deadline: new Date("2026-12-15T18:00:00"),
    status: "IN_PROGRESS",
    notes: null,
    machineId: null,
    factoryId: "f1",
    ...partial,
  } as ProductionOrder;
}

describe("machine reference extraction", () => {
  it("finds 'Machine 3', 'machine number 3' and 'M3' styles", () => {
    expect(extractMachineRefTexts("Machine 3 has stopped")).toContain("M3");
    expect(extractMachineRefTexts("machine no. 4 is leaking")).toContain("M4");
    expect(extractMachineRefTexts("M3 is down")).toContain("M3");
  });

  it("finds category keywords", () => {
    expect(extractMachineRefTexts("the injection press is leaking")).toContain("injection press");
    expect(extractMachineRefTexts("lathe vibration")).toContain("lathe");
  });

  it("finds nothing in unrelated text", () => {
    expect(extractMachineRefTexts("quality rejected 60 housings")).toEqual([]);
  });
});

describe("machine resolution", () => {
  const machines = [
    machine({ id: "m1", code: "M1", name: "CNC Lathe 1", category: "CNC Turning" }),
    machine({ id: "m3", code: "M3", name: "CNC Machining Center 3", category: "CNC Milling" }),
    machine({ id: "m4", code: "M4", name: "Injection Moulding Press 1", category: "Injection Moulding" }),
  ];

  it("resolves 'Machine 3' uniquely to M3", () => {
    const r = resolveMachine("Machine 3 has stopped", machines);
    expect(r?.outcome).toBe("unique");
    expect(r?.candidates[0].entity.code).toBe("M3");
  });

  it("resolves 'injection press' to the press machine", () => {
    const r = resolveMachine("the injection press is leaking", machines);
    expect(r?.outcome).toBe("unique");
    expect(r?.candidates[0].entity.code).toBe("M4");
  });

  it("returns none for unknown machine numbers", () => {
    const r = resolveMachine("machine 9 is down", machines);
    expect(r?.outcome).toBe("none");
  });

  it("returns null when no reference exists", () => {
    expect(resolveMachine("quality issue on housings", machines)).toBeNull();
  });
});

describe("order hints", () => {
  it("extracts quantity and weekday", () => {
    const hints = extractOrderHints("the 500-unit order for Friday is affected");
    expect(hints.quantityHint).toBe(500);
    expect(hints.deadlineHint?.toLowerCase()).toBe("friday");
    expect(hints.deadlineDate).not.toBeNull();
  });

  it("ignores small numbers", () => {
    expect(extractOrderHints("2 units scrapped").quantityHint).toBeNull();
  });
});

describe("nextWeekday", () => {
  it("returns a strictly future date of the requested weekday", () => {
    const from = new Date("2026-11-29T10:00:00"); // a Sunday
    const friday = nextWeekday("friday", from);
    expect(friday).not.toBeNull();
    expect(friday!.getDay()).toBe(5);
    expect(friday!.getTime()).toBeGreaterThan(from.getTime());
    const days = (friday!.getTime() - from.getTime()) / 86400000;
    expect(days).toBeGreaterThan(0);
    expect(days).toBeLessThanOrEqual(7);
  });

  it("returns null for non-weekday words", () => {
    expect(nextWeekday("someday")).toBeNull();
  });
});

describe("order resolution", () => {
  const orders = [
    order({ id: "o1", orderNumber: "PO-2041", productName: "Brake Caliper Housing", targetQuantity: 500, deadline: nextWeekday("friday")! }),
    order({ id: "o2", orderNumber: "PO-2042", productName: "Gearbox Shaft", targetQuantity: 1200 }),
  ];

  it("resolves 'the 500-unit order for Friday' uniquely via quantity+deadline", () => {
    const results = resolveOrders("the 500-unit order for Friday is affected", orders);
    const matched = results.flatMap((r) => r.resolution.candidates);
    expect(matched.map((c) => c.entity.orderNumber)).toContain("PO-2041");
  });

  it("resolves 'the gearbox shaft order' via product name", () => {
    const results = resolveOrders("the gearbox shaft order will not finish", orders);
    const unique = results.filter((r) => r.resolution.outcome === "unique");
    expect(unique.some((r) => r.resolution.candidates[0].entity.orderNumber === "PO-2042")).toBe(true);
  });

  it("resolves explicit order numbers", () => {
    const results = resolveOrders("PO-2042 is delayed", orders);
    expect(results.some((r) => r.ref === "PO-2042" && r.resolution.outcome === "unique")).toBe(true);
  });
});

describe("material resolution", () => {
  const materials = [
    { id: "mat2", code: "MAT-002", name: "Steel Rod 20mm EN8", unit: "kg", availableQuantity: 240, reorderLevel: 400, leadTimeDays: 5, factoryId: "f1" },
    { id: "mat6", code: "MAT-006", name: "Bearing Assembly 6204 (spare)", unit: "pcs", availableQuantity: 3, reorderLevel: 6, leadTimeDays: 6, factoryId: "f1" },
  ] as Material[];

  it("resolves '20 mm steel rod'", () => {
    const r = resolveMaterial("running short of 20 mm steel rod", materials);
    expect(r?.outcome).toBe("unique");
    expect(r?.candidates[0].entity.code).toBe("MAT-002");
  });

  it("returns null when nothing matches", () => {
    expect(resolveMaterial("no materials mentioned here", materials)).toBeNull();
  });
});

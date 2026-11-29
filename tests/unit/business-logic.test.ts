import { describe, it, expect } from "vitest";
import { remainingMaterialNeed, remainingQuantity, deadlineRisk } from "@/services/production-service";
import { stockShortage, coverageRatio, isBelowReorderLevel } from "@/services/inventory-service";
import { canTransitionIncidentStatus } from "@/config/domain";
import { renderHandoverText, type HandoverData } from "@/services/handover-service";
import { extractWithRules } from "@/lib/ai/rule-based-extractor";
import { validateExtractionJson } from "@/lib/ai/provider";

describe("production calculations", () => {
  it("computes remaining quantity", () => {
    expect(remainingQuantity({ targetQuantity: 500, completedQuantity: 210 })).toBe(290);
    expect(remainingQuantity({ targetQuantity: 500, completedQuantity: 500 })).toBe(0);
    expect(remainingQuantity({ targetQuantity: 500, completedQuantity: 900 })).toBe(0);
  });

  it("scales material need proportionally to remaining work", () => {
    // 610 kg for 1200 units, 540 done → 660 remaining → 335.5 kg
    expect(remainingMaterialNeed({ targetQuantity: 1200, completedQuantity: 540 }, 610)).toBe(335.5);
    expect(remainingMaterialNeed({ targetQuantity: 1200, completedQuantity: 1200 }, 610)).toBe(0);
  });

  it("classifies deadline risk without inventing certainty", () => {
    expect(deadlineRisk(2, 100)).toBe("at_risk");
    expect(deadlineRisk(-1, 100)).toBe("at_risk");
    expect(deadlineRisk(5, 100)).toBe("watch");
    expect(deadlineRisk(30, 100)).toBe("ok");
    expect(deadlineRisk(30, 0)).toBe("ok");
    expect(deadlineRisk(NaN, 100)).toBe("unknown");
  });
});

describe("inventory calculations", () => {
  it("computes shortfalls", () => {
    expect(stockShortage(240, 335.5)).toBe(95.5);
    expect(stockShortage(400, 335.5)).toBe(0);
  });

  it("computes coverage ratios", () => {
    expect(coverageRatio(240, 335.5)).toBe(0.72);
    expect(coverageRatio(500, 0)).toBe(1);
  });

  it("detects below reorder level", () => {
    expect(isBelowReorderLevel({ availableQuantity: 240, reorderLevel: 400 })).toBe(true);
    expect(isBelowReorderLevel({ availableQuantity: 400, reorderLevel: 400 })).toBe(false);
  });
});

describe("incident status transitions", () => {
  it("allows forward transitions", () => {
    expect(canTransitionIncidentStatus("NEW", "UNDER_REVIEW")).toBe(true);
    expect(canTransitionIncidentStatus("IN_PROGRESS", "RESOLVED")).toBe(true);
    expect(canTransitionIncidentStatus("ACTION_REQUIRED", "IN_PROGRESS")).toBe(true);
  });

  it("blocks invalid transitions", () => {
    expect(canTransitionIncidentStatus("RESOLVED", "NEW")).toBe(false);
    expect(canTransitionIncidentStatus("RESOLVED", "IN_PROGRESS")).toBe(false);
  });
});

describe("rule-based extractor", () => {
  it("classifies the six categories", () => {
    expect(extractWithRules("Machine 3 has stopped because the bearing overheated").category).toBe("MACHINE_BREAKDOWN");
    expect(extractWithRules("we are short of steel rod, no stock left").category).toBe("MATERIAL_SHORTAGE");
    expect(extractWithRules("the shaft order is delayed and behind schedule").category).toBe("PRODUCTION_DELAY");
    expect(extractWithRules("quality rejected 60 housings due to porosity defects").category).toBe("QUALITY_ISSUE");
    expect(extractWithRules("the operator is absent, no manpower on second shift").category).toBe("LABOUR_ISSUE");
    expect(extractWithRules("housekeeping near the paint shop needs attention").category).toBe("GENERAL");
  });

  it("extracts cause, quantity and deadline from the demo scenario", () => {
    const e = extractWithRules(
      "Machine 3 has stopped because the bearing overheated. The 500-unit order for Friday is affected.",
    );
    expect(e.category).toBe("MACHINE_BREAKDOWN");
    expect(e.machineRef).toBe("Machine 3");
    expect(e.cause).toContain("bearing overheated");
    expect(e.affectedQty).toBe(500);
    expect(e.deadlineHint?.toLowerCase()).toBe("friday");
    expect(e.urgency.level).toBe("HIGH");
    expect(e.suggestedActions.length).toBeGreaterThan(0);
    expect(e.missingInfo.length).toBeGreaterThan(0);
  });

  it("never invents quantities or dates that are absent", () => {
    const e = extractWithRules("There is a quality problem in the assembly area.");
    expect(e.affectedQty).toBeNull();
    expect(e.deadlineHint).toBeNull();
    expect(e.machineRef).toBeNull();
  });
});

describe("AI output validation", () => {
  const valid = {
    category: "MACHINE_BREAKDOWN",
    title: "M3 breakdown",
    description: "Bearing overheated, machine stopped.",
    machineRef: "Machine 3",
    cause: "bearing overheated",
    affectedOrderRefs: ["500-unit order"],
    affectedQty: 500,
    deadlineHint: "Friday",
    department: "MAINTENANCE",
    urgency: { level: "HIGH", reason: "stoppage" },
    suggestedActions: [{ title: "Inspect machine", description: "Send maintenance." }],
    missingInfo: ["repair time unknown"],
    ambiguities: [],
  };

  it("accepts a valid payload", () => {
    expect(validateExtractionJson(valid)?.category).toBe("MACHINE_BREAKDOWN");
  });

  it("rejects invalid category", () => {
    expect(validateExtractionJson({ ...valid, category: "SOMETHING_ELSE" })).toBeNull();
  });

  it("rejects missing fields", () => {
    expect(validateExtractionJson({ category: "GENERAL" })).toBeNull();
  });

  it("rejects out-of-range quantities", () => {
    expect(validateExtractionJson({ ...valid, affectedQty: 12.5 })).toBeNull();
  });
});

describe("handover rendering", () => {
  const data: HandoverData = {
    unresolvedIncidents: [
      {
        code: "INC-0003",
        title: "M3 breakdown reported",
        status: "IN_PROGRESS",
        priority: "HIGH",
        category: "MACHINE_BREAKDOWN",
        machineCode: "M3",
        pendingActions: 2,
        latestUpdate: "Priya Nair: Approved action: Send maintenance to inspect M3 — done",
      },
    ],
    ordersAtRisk: [
      {
        orderNumber: "PO-2041",
        productName: "Brake Caliper Housing",
        status: "AT_RISK",
        remaining: 290,
        deadline: "2 Dec 2026",
        daysLeft: 3,
        machineCode: "M6",
        linkedIncidentCodes: ["INC-0003"],
      },
    ],
    machinesNotAvailable: [{ code: "M3", name: "CNC Machining Center 3", status: "UNDER_MAINTENANCE", note: "—" }],
    materialsBelowReorder: [{ code: "MAT-002", name: "Steel Rod 20mm EN8", available: 240, unit: "kg", reorderLevel: 400 }],
    pendingActions: [{ incidentCode: "INC-0003", title: "Notify production manager", department: "MANAGEMENT", priority: "HIGH" }],
    generatedAt: new Date("2026-11-29T08:00:00").toISOString(),
  };

  it("renders only facts present in the data", () => {
    const text = renderHandoverText(data);
    expect(text).toContain("INC-0003");
    expect(text).toContain("290 units remaining");
    expect(text).toContain("under maintenance");
    expect(text).toContain("240 kg in stock");
    expect(text).toContain("ACTIONS AWAITING APPROVAL");
    expect(text).not.toContain("undefined");
    expect(text).not.toContain("null");
  });

  it("renders empty sections explicitly", () => {
    const empty: HandoverData = { ...data, unresolvedIncidents: [], ordersAtRisk: [], machinesNotAvailable: [], materialsBelowReorder: [], pendingActions: [] };
    const text = renderHandoverText(empty);
    expect(text).toContain("None. All incidents resolved.");
    expect(text).toContain("None flagged.");
  });
});

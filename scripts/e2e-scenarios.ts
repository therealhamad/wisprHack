/**
 * E2E scenario walkthrough against the real service layer + database.
 * Run: npx tsx scripts/e2e-scenarios.ts
 * Re-seed afterwards: npx prisma db seed
 */
import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { prepareIncidentDraft, createIncident, computeImpactForIncident, changeIncidentStatus } from "../src/services/incident-service";
import { decideAction } from "../src/services/action-service";
import { buildHandoverData, renderHandoverText } from "../src/services/handover-service";
import type { ExtractedIncident } from "../src/types/domain";

const db = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: "file:./prisma/dev.db" }),
});

async function scenario1MachineBreakdown() {
  console.log("\n=== SCENARIO 1: machine breakdown ===");
  const text =
    "Machine 3 has stopped because the bearing overheated. The 500-unit order for Friday is affected. We have another machine available, but maintenance needs to inspect it before we move production.";

  const { draft, degraded } = await prepareIncidentDraft(text);
  console.log("extracted:", {
    category: draft.extraction.category,
    machineRef: draft.extraction.machineRef,
    qty: draft.extraction.affectedQty,
    deadline: draft.extraction.deadlineHint,
    priority: draft.extraction.urgency.level,
    source: draft.extraction.source,
    degraded,
  });
  console.log("machine resolution:", draft.machineResolution?.outcome, draft.machineResolution?.candidates.map((c) => `${c.entity.code} (${c.matchReason})`));
  console.log("order resolutions:", draft.orderResolutions.map((r) => `${r.ref} -> ${r.resolution.outcome}: ${r.resolution.candidates.map((c) => c.entity.orderNumber).join(",")}`));

  const machineId = draft.suggestedMachineId;
  const orderIds = draft.suggestedOrderIds;
  if (!machineId || orderIds.length === 0) throw new Error("Scenario 1: resolution failed");

  const extraction: ExtractedIncident = { ...draft.extraction };
  const incident = await createIncident({
    originalUpdate: text,
    extraction,
    machineId,
    orderLinks: orderIds.map((orderId) => ({ orderId, note: "reported by supervisor" })),
    reportedById: null,
  });
  console.log("created:", incident.code, incident.status);

  const impact = await computeImpactForIncident(incident.id);
  console.log("impact: orders:", impact.affectedOrders.map((o) => `${o.orderNumber} risk=${o.deadlineRisk} remaining=${o.remainingQuantity}`));
  console.log("alternatives:", impact.alternativeMachines.map((a) => `${a.machine.code} usable=${a.usable}`));
  console.log("risks:", impact.risks.map((r) => `[${r.severity}] ${r.statement}`));
  console.log("unknowns:", impact.unknowns.length);

  const actions = await db.recommendedAction.findMany({ where: { incidentId: incident.id } });
  console.log("actions:", actions.map((a) => `${a.title} [${a.approvalStatus}] effect=${a.effectType}`));

  // Approve the maintenance action
  const maint = actions.find((a) => a.title.includes("maintenance"));
  if (!maint) throw new Error("no maintenance action");
  const m3Before = await db.machine.findUniqueOrThrow({ where: { code: "M3" } });
  const r1 = await decideAction(maint.id, "APPROVED", "Priya Nair");
  console.log("approve maintenance:", r1);
  const m3After = await db.machine.findUniqueOrThrow({ where: { code: "M3" } });
  console.log(`M3 status: ${m3Before.status} -> ${m3After.status}`);
  if (m3After.status !== "UNDER_MAINTENANCE") throw new Error("M3 status not applied");

  // Approve flagging
  const flag = actions.find((a) => a.title.includes("Flag"));
  if (flag) {
    const r2 = await decideAction(flag.id, "APPROVED", "Priya Nair");
    console.log("approve flag:", r2.effectSummary);
    const po = await db.productionOrder.findUniqueOrThrow({ where: { orderNumber: "PO-2041" } });
    console.log("PO-2041 status:", po.status);
  }

  // Approve reassignment if present
  const reassign = actions.find((a) => a.title.includes("Reassign"));
  if (reassign) {
    const r3 = await decideAction(reassign.id, "APPROVED", "Priya Nair");
    console.log("approve reassign:", r3.effectSummary);
    const po = await db.productionOrder.findUniqueOrThrow({ where: { orderNumber: "PO-2041" } });
    const machine = po.machineId ? await db.machine.findUnique({ where: { id: po.machineId } }) : null;
    console.log("PO-2041 now on:", machine?.code);
  }

  // Double approval must fail
  const r4 = await decideAction(maint.id, "APPROVED", "Priya Nair");
  console.log("double approve blocked:", !r4.ok, r4.error);

  // Resolve incident without notes must fail; with notes must succeed
  const badResolve = await changeIncidentStatus(incident.id, "RESOLVED", "Priya Nair");
  console.log("resolve without notes blocked:", !badResolve.ok, badResolve.error);
  const okResolve = await changeIncidentStatus(incident.id, "RESOLVED", "Priya Nair", { resolutionNotes: "Bearing replaced; test run ok." });
  console.log("resolve with notes:", okResolve.ok);

  return incident.id;
}

async function scenario2MaterialShortage() {
  console.log("\n=== SCENARIO 2: material shortage ===");
  const text =
    "We are running short of 20 mm steel rod, only a few kilograms left in stores. The gearbox shaft order for Meridian will not finish without buying more material this week.";

  const { draft } = await prepareIncidentDraft(text);
  console.log("extracted:", {
    category: draft.extraction.category,
    priority: draft.extraction.urgency.level,
    missing: draft.extraction.missingInfo,
  });

  const incident = await createIncident({
    originalUpdate: text,
    extraction: { ...draft.extraction },
    machineId: null,
    orderLinks: draft.suggestedOrderIds.map((orderId) => ({ orderId, note: "consumes this material" })),
    reportedById: null,
  });
  console.log("created:", incident.code);

  const impact = await computeImpactForIncident(incident.id);
  console.log("materials:", impact.materials.map((m) => `${m.code} avail=${m.available} belowReorder=${m.belowReorder}`));
  console.log("risks:", impact.risks.map((r) => `[${r.severity}] ${r.statement}`));

  const actions = await db.recommendedAction.findMany({ where: { incidentId: incident.id } });
  console.log("actions:", actions.map((a) => `${a.title} [${a.approvalStatus}]`));

  // Reject one action — must not mutate anything
  const flag = actions.find((a) => a.title.includes("Flag"));
  if (flag) {
    const before = await db.productionOrder.findMany({ where: { id: { in: (JSON.parse(flag.effectPayloadJson ?? "{}") as { orderIds?: string[] }).orderIds ?? [] } } });
    const r = await decideAction(flag.id, "REJECTED", "Priya Nair");
    const after = await db.productionOrder.findMany({ where: { id: { in: before.map((b) => b.id) } } });
    const unchanged = before.every((b) => after.find((a) => a.id === b.id)?.status === b.status);
    console.log("rejected flag:", r.ok, "orders unchanged:", unchanged);
  }

  // Approve procurement (notification)
  const proc = actions.find((a) => a.title.includes("procurement"));
  if (proc) {
    const r = await decideAction(proc.id, "APPROVED", "Priya Nair");
    console.log("approve procurement:", r.effectSummary);
  }
  return incident.id;
}

async function checkHandover() {
  console.log("\n=== HANDOVER ===");
  const data = await buildHandoverData();
  console.log(renderHandoverText(data));
}

async function main() {
  await scenario1MachineBreakdown();
  await scenario2MaterialShortage();
  await checkHandover();
  const incidentCount = await db.incident.count();
  const actionCount = await db.recommendedAction.count();
  const activityCount = await db.activityLog.count();
  console.log(`\nTotals: incidents=${incidentCount} actions=${actionCount} activityEntries=${activityCount}`);
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

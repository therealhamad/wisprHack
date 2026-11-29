/**
 * Seed data for Shree Balaji Precision Components — a fictional mid-size
 * auto-component manufacturer in Pune. Dates are generated relative to
 * "now" so the demo always shows live deadlines. Re-running the seed
 * resets the database to this known state.
 */
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

import "dotenv/config";

const db = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL }),
});

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const daysFromNow = (n: number, hour = 18) => {
  const d = new Date(now + n * DAY);
  d.setHours(hour, 0, 0, 0);
  return d;
};
const daysAgo = (n: number) => new Date(now - n * DAY);

async function main() {
  await db.activityLog.deleteMany();
  await db.recommendedAction.deleteMany();
  await db.incidentOrder.deleteMany();
  await db.incident.deleteMany();
  await db.orderMaterial.deleteMany();
  await db.productionOrder.deleteMany();
  await db.material.deleteMany();
  await db.machine.deleteMany();
  await db.employee.deleteMany();
  await db.factory.deleteMany();

  const factory = await db.factory.create({
    data: {
      name: "Shree Balaji Precision Components",
      location: "Bhosari Industrial Estate, Pune, Maharashtra",
      description:
        "Tier-2 auto component manufacturer: CNC machined parts, injection moulded components and sub-assemblies for passenger vehicle OEMs.",
    },
  });

  const employees = await Promise.all(
    [
      {
        name: "Ramesh Pawar",
        role: "Shift Supervisor (A shift)",
        department: "PRODUCTION",
        phone: "+91 98220 11234",
        email: "ramesh.pawar@balajiprecision.in",
      },
      {
        name: "Priya Nair",
        role: "Production Manager",
        department: "PRODUCTION",
        phone: "+91 98220 55110",
        email: "priya.nair@balajiprecision.in",
      },
      {
        name: "Vijay Kulkarni",
        role: "Maintenance Technician",
        department: "MAINTENANCE",
        phone: "+91 90280 77321",
        email: "vijay.kulkarni@balajiprecision.in",
      },
      {
        name: "Anjali Deshmukh",
        role: "Inventory Manager",
        department: "INVENTORY",
        phone: "+91 99700 42118",
        email: "anjali.deshmukh@balajiprecision.in",
      },
      {
        name: "Suresh Iyer",
        role: "Quality Inspector",
        department: "QUALITY",
        phone: "+91 88888 30142",
        email: "suresh.iyer@balajiprecision.in",
      },
    ].map((e) => db.employee.create({ data: { ...e, factoryId: factory.id } })),
  );
  const [ramesh, , vijay, anjali] = employees;

  const machines = await Promise.all(
    [
      {
        code: "M1",
        name: "CNC Lathe 1",
        category: "CNC Turning",
        status: "OPERATIONAL",
        location: "Machine shop — bay 1",
        lastMaintenanceAt: daysAgo(21),
        nextMaintenanceDue: daysFromNow(9),
      },
      {
        code: "M2",
        name: "CNC Lathe 2",
        category: "CNC Turning",
        status: "OPERATIONAL",
        location: "Machine shop — bay 1",
        lastMaintenanceAt: daysAgo(12),
        nextMaintenanceDue: daysFromNow(18),
      },
      {
        code: "M3",
        name: "CNC Machining Center 3",
        category: "CNC Milling",
        status: "OPERATIONAL",
        location: "Machine shop — bay 2",
        lastMaintenanceAt: daysAgo(40),
        nextMaintenanceDue: daysFromNow(2),
      },
      {
        code: "M4",
        name: "Injection Moulding Press 1",
        category: "Injection Moulding",
        status: "UNDER_MAINTENANCE",
        location: "Moulding shop",
        lastMaintenanceAt: daysAgo(1),
        nextMaintenanceDue: daysFromNow(1),
      },
      {
        code: "M5",
        name: "Assembly Line A",
        category: "Assembly",
        status: "OPERATIONAL",
        location: "Assembly hall",
        lastMaintenanceAt: daysAgo(8),
        nextMaintenanceDue: daysFromNow(22),
      },
      {
        code: "M6",
        name: "Vertical Machining Center 2",
        category: "CNC Milling",
        status: "IDLE",
        location: "Machine shop — bay 2",
        capacityNote: "Backup milling capacity; tooling for bracket jobs needs 2h changeover.",
        lastMaintenanceAt: daysAgo(6),
        nextMaintenanceDue: daysFromNow(24),
      },
    ].map((m) => db.machine.create({ data: { ...m, factoryId: factory.id } })),
  );
  const [m1, m2, m3, , , m6] = machines;

  const materials = await Promise.all(
    [
      { code: "MAT-001", name: "Aluminium Alloy Ingot (LM6)", unit: "kg", availableQuantity: 850, reorderLevel: 500, leadTimeDays: 7 },
      { code: "MAT-002", name: "Steel Rod 20mm EN8", unit: "kg", availableQuantity: 240, reorderLevel: 400, leadTimeDays: 5 },
      { code: "MAT-003", name: "Cutting Fluid (semi-synthetic)", unit: "litres", availableQuantity: 60, reorderLevel: 40, leadTimeDays: 3 },
      { code: "MAT-004", name: "ABS Granules (natural)", unit: "kg", availableQuantity: 320, reorderLevel: 250, leadTimeDays: 10 },
      { code: "MAT-005", name: "Fastener Kit M8 (zinc plated)", unit: "pcs", availableQuantity: 4200, reorderLevel: 2000, leadTimeDays: 4 },
      { code: "MAT-006", name: "Bearing Assembly 6204 (spare)", unit: "pcs", availableQuantity: 3, reorderLevel: 6, leadTimeDays: 6 },
    ].map((m) => db.material.create({ data: { ...m, factoryId: factory.id } })),
  );
  const matByCode = Object.fromEntries(materials.map((m) => [m.code, m.id]));

  const orders = await Promise.all([
    db.productionOrder.create({
      data: {
        orderNumber: "PO-2041",
        productName: "Brake Caliper Housing",
        customerName: "AutoLine Motors",
        targetQuantity: 500,
        completedQuantity: 210,
        plannedStart: daysAgo(4),
        deadline: daysFromNow(3),
        status: "IN_PROGRESS",
        machineId: m3.id,
        factoryId: factory.id,
        notes: "Customer penalty clause after deadline; dispatch via FTl on deadline morning.",
        orderMaterials: {
          create: [
            { materialId: matByCode["MAT-001"], requiredQuantity: 420 },
            { materialId: matByCode["MAT-003"], requiredQuantity: 35 },
          ],
        },
      },
    }),
    db.productionOrder.create({
      data: {
        orderNumber: "PO-2042",
        productName: "Gearbox Shaft",
        customerName: "Meridian Transmissions",
        targetQuantity: 1200,
        completedQuantity: 540,
        plannedStart: daysAgo(9),
        deadline: daysFromNow(10),
        status: "IN_PROGRESS",
        machineId: m1.id,
        factoryId: factory.id,
        orderMaterials: {
          create: [
            { materialId: matByCode["MAT-002"], requiredQuantity: 610 },
            { materialId: matByCode["MAT-003"], requiredQuantity: 45 },
          ],
        },
      },
    }),
    db.productionOrder.create({
      data: {
        orderNumber: "PO-2043",
        productName: "Sensor Mount Bracket",
        customerName: "Kraft Automotive",
        targetQuantity: 800,
        completedQuantity: 0,
        plannedStart: daysFromNow(2),
        deadline: daysFromNow(8),
        status: "PLANNED",
        machineId: m2.id,
        factoryId: factory.id,
        orderMaterials: {
          create: [
            { materialId: matByCode["MAT-001"], requiredQuantity: 260 },
            { materialId: matByCode["MAT-005"], requiredQuantity: 1600 },
          ],
        },
      },
    }),
    db.productionOrder.create({
      data: {
        orderNumber: "PO-2044",
        productName: "HVAC Vent Housing (moulded)",
        customerName: "CoolAir Systems",
        targetQuantity: 2000,
        completedQuantity: 780,
        plannedStart: daysAgo(6),
        deadline: daysFromNow(6),
        status: "IN_PROGRESS",
        machineId: machines[3].id,
        factoryId: factory.id,
        notes: "Paused while press M4 is under maintenance for hydraulic seal replacement.",
        orderMaterials: {
          create: [{ materialId: matByCode["MAT-004"], requiredQuantity: 300 }],
        },
      },
    }),
    db.productionOrder.create({
      data: {
        orderNumber: "PO-2039",
        productName: "Door Latch Striker",
        customerName: "AutoLine Motors",
        targetQuantity: 3000,
        completedQuantity: 3000,
        plannedStart: daysAgo(25),
        deadline: daysAgo(3),
        status: "COMPLETED",
        machineId: m6.id,
        factoryId: factory.id,
      },
    }),
  ]);
  const [, po2042, , po2044] = orders;

  // Historical incidents with full audit trail.
  const inc1 = await db.incident.create({
    data: {
      code: "INC-0001",
      title: "Injection press M4 hydraulic leak — seal replacement",
      category: "MACHINE_BREAKDOWN",
      description:
        "Hydraulic pressure drop on injection moulding press M4 during night shift. Maintenance traced the leak to a worn cylinder seal. Press taken up for seal replacement.",
      originalUpdate:
        "Injection press number 4 is leaking hydraulic oil from the main cylinder, pressure keeps dropping. We stopped the moulding job for the vent housings last night.",
      reportedCause: "Worn hydraulic cylinder seal",
      priority: "HIGH",
      status: "RESOLVED",
      machineId: machines[3].id,
      reportedById: ramesh.id,
      factoryId: factory.id,
      resolvedAt: daysAgo(1),
      createdAt: daysAgo(2),
      extractedJson: JSON.stringify({
        category: "MACHINE_BREAKDOWN",
        machineRef: "injection press number 4",
        cause: "hydraulic oil leak from main cylinder",
        affectedOrderRefs: ["vent housings"],
      }),
      affectedOrders: {
        create: [{ orderId: po2044.id, note: "Moulding job paused while press is down." }],
      },
      activity: {
        create: [
          { actor: "Ramesh Pawar", action: "Incident reported via dictated update", newState: "NEW", createdAt: daysAgo(2) },
          { actor: "Priya Nair", action: "Approved action: create maintenance request for M4", previousState: "PENDING", newState: "APPROVED", createdAt: daysAgo(2) },
          { actor: "Vijay Kulkarni", action: "Seal replacement completed, press under trial run", previousState: "IN_PROGRESS", newState: "RESOLVED", createdAt: daysAgo(1) },
        ],
      },
    },
  });
  await db.recommendedAction.create({
    data: {
      incidentId: inc1.id,
      title: "Create maintenance request for press M4",
      description: "Raise a maintenance job to inspect and replace the hydraulic cylinder seal on press M4.",
      reason: "Reported hydraulic leak with pressure drop; press cannot run safely until sealed.",
      department: "MAINTENANCE",
      priority: "HIGH",
      approvalStatus: "APPROVED",
      executionStatus: "COMPLETED",
      effectType: "SET_MACHINE_UNDER_MAINTENANCE",
      effectPayloadJson: JSON.stringify({ machineId: machines[3].id }),
      approvedAt: daysAgo(2),
      completedAt: daysAgo(1),
      assigneeId: vijay.id,
      createdAt: daysAgo(2),
    },
  });

  const inc2 = await db.incident.create({
    data: {
      code: "INC-0002",
      title: "Steel rod 20mm stock below reorder level",
      category: "MATERIAL_SHORTAGE",
      description:
        "Stores flagged EN8 20mm steel rod at 240 kg against a reorder level of 400 kg. PO-2042 (Gearbox Shaft) consumes ~610 kg to finish and cannot complete on current stock.",
      originalUpdate:
        "Stores is showing only 240 kg of 20 mm steel rod left, the gearbox shaft order needs much more than that before next week.",
      reportedCause: "Consumption outpaced the last purchase order",
      priority: "MEDIUM",
      status: "IN_PROGRESS",
      reportedById: anjali.id,
      factoryId: factory.id,
      createdAt: daysAgo(1),
      extractedJson: JSON.stringify({
        category: "MATERIAL_SHORTAGE",
        materialRef: "20 mm steel rod",
        affectedOrderRefs: ["gearbox shaft"],
      }),
      affectedOrders: {
        create: [{ orderId: po2042.id, note: "Order requires ~610 kg; stock is 240 kg." }],
      },
      activity: {
        create: [
          { actor: "Anjali Deshmukh", action: "Incident reported via dictated update", newState: "NEW", createdAt: daysAgo(1) },
          { actor: "Priya Nair", action: "Status changed to IN_PROGRESS", previousState: "NEW", newState: "IN_PROGRESS", createdAt: daysAgo(1) },
        ],
      },
    },
  });
  await db.recommendedAction.create({
    data: {
      incidentId: inc2.id,
      title: "Raise procurement request for EN8 20mm steel rod",
      description: "Purchase at least 500 kg of EN8 20mm rod (5-day lead time) to cover PO-2042 balance.",
      reason: "Stock 240 kg is below reorder level 400 kg and short of PO-2042 requirement.",
      department: "INVENTORY",
      priority: "HIGH",
      approvalStatus: "PENDING",
      executionStatus: "OPEN",
      effectType: "LOG_NOTIFICATION",
      assigneeId: anjali.id,
      createdAt: daysAgo(1),
    },
  });

  console.log("Seed complete:", {
    factory: factory.name,
    machines: machines.length,
    orders: orders.length,
    materials: materials.length,
    employees: employees.length,
    incidents: 2,
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());

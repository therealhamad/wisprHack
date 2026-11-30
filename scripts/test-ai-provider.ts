/**
 * Live test of the configured AI extraction provider.
 * Run: npx tsx scripts/test-ai-provider.ts
 */
import "dotenv/config";
import { getExtractionProvider, extractIncident } from "../src/lib/ai/provider";

const CASES = [
  {
    name: "machine breakdown (demo scenario)",
    text: "Machine 3 has stopped because the bearing overheated. The 500-unit order for Friday is affected. We have another machine available, but maintenance needs to inspect it before we move production.",
    expectCategory: "MACHINE_BREAKDOWN",
  },
  {
    name: "material shortage",
    text: "We are running short of 20 mm steel rod, only a few kilograms left in stores. The gearbox shaft order will not finish without buying more material this week.",
    expectCategory: "MATERIAL_SHORTAGE",
  },
  {
    name: "quality issue",
    text: "Quality rejected around 60 housings this morning because of porosity. The caliper housing order needs rework before dispatch on Thursday.",
    expectCategory: "QUALITY_ISSUE",
  },
  {
    name: "vague update (must produce missingInfo, not invent facts)",
    text: "Something is wrong with the assembly area since the morning tea break.",
    expectCategory: null,
  },
];

async function main() {
  const provider = getExtractionProvider();
  console.log(`provider: ${provider.name}`);

  let pass = 0;
  let fail = 0;
  for (const c of CASES) {
    try {
      const { incident, degraded, error } = await extractIncident(c.text);
      const categoryOk = c.expectCategory === null || incident.category === c.expectCategory;
      const noDegradation = !degraded;
      const ok = categoryOk && noDegradation;
      if (ok) pass += 1;
      else fail += 1;
      console.log(`\n--- ${c.name}: ${ok ? "PASS" : "FAIL"}${degraded ? ` (degraded: ${error})` : ""}`);
      console.log(JSON.stringify(
        {
          category: incident.category,
          title: incident.title,
          machineRef: incident.machineRef,
          affectedQty: incident.affectedQty,
          deadlineHint: incident.deadlineHint,
          urgency: incident.urgency.level,
          cause: incident.cause,
          suggestedActions: incident.suggestedActions.map((a) => a.title),
          missingInfo: incident.missingInfo,
          ambiguities: incident.ambiguities,
          source: incident.source,
        },
        null,
        2,
      ));
    } catch (err) {
      fail += 1;
      console.log(`\n--- ${c.name}: ERROR`);
      console.error(err instanceof Error ? err.message : err);
    }
  }
  console.log(`\nResult: ${pass} passed, ${fail} failed`);
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

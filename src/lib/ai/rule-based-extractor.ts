/**
 * Deterministic rule-based incident extractor.
 *
 * Primary provider for the demo (no API key required) and the fallback when
 * the LLM provider fails. It recognises natural phrasings of the six
 * incident categories using keyword and pattern matching — it does not
 * resolve entities (that is entity-resolution's job) and it never invents
 * quantities, dates or records that are not stated in the text.
 */
import type { ExtractedIncident } from "@/types/domain";
import type { IncidentCategory } from "@/config/domain";

interface CategoryRule {
  category: IncidentCategory;
  keywords: [RegExp, number][];
}

const CATEGORY_RULES: CategoryRule[] = [
  {
    category: "MACHINE_BREAKDOWN",
    keywords: [
      [/\b(breakdown|broken|stopped|shut down|shutdown|not working|out of order|failed|failure|jammed|seized|overheat(?:ed|ing)?|leak(?:age|ing)?|vibration)\b/i, 3],
      [/\b(machine|press|lathe|miller|grinder|line)\b/i, 1],
    ],
  },
  {
    category: "MATERIAL_SHORTAGE",
    keywords: [
      [/\b(shortage|short of|ran out|running out|no stock|low stock|out of stock|not enough material|insufficient)\b/i, 3],
      [/\b(material|stock|rod|sheet|granules|ingot|fluid|fastener|bearing|raw)\b/i, 1],
    ],
  },
  {
    category: "PRODUCTION_DELAY",
    keywords: [
      [/\b(delay|delayed|behind schedule|slipping|late|backlog|pending since|will miss)\b/i, 3],
      [/\b(production|schedule|output|target)\b/i, 1],
    ],
  },
  {
    category: "QUALITY_ISSUE",
    keywords: [
      [/\b(reject(?:ed|s|ion)?|scrap|defect(?:ive)?|quality|out of spec|tolerance|dimension(?:al)?|rework|nc\b|non-?conformance)\b/i, 3],
    ],
  },
  {
    category: "LABOUR_ISSUE",
    keywords: [
      [/\b(absent|absenteeism|operator (?:is )?(?:on leave|absent|unavailable)|no operator|manpower|staff short|labour|labor|shift (?:is )?short(?:-?handed)?|resigned)\b/i, 3],
    ],
  },
  {
    category: "GENERAL",
    keywords: [[/.+/, 0]],
  },
];

export function classifyCategory(text: string): { category: IncidentCategory; confidenceNote: string } {
  let best: { category: IncidentCategory; score: number } = { category: "GENERAL", score: 0 };
  for (const rule of CATEGORY_RULES) {
    let score = 0;
    for (const [re, weight] of rule.keywords) {
      const matches = text.match(new RegExp(re.source, "gi"));
      if (matches) score += weight * Math.min(2, matches.length);
    }
    if (score > best.score) best = { category: rule.category, score };
  }
  return {
    category: best.category,
    confidenceNote:
      best.score >= 3 ? "matched strong category keywords" : "no strong category keywords — classified as general",
  };
}

/** "Machine 3 has stopped because the bearing overheated" → cause extraction. */
export function extractCause(text: string): string | null {
  const patterns = [
    /\bbecause\s+of\s+([^.,;]{3,120})/i,
    /\bbecause\s+([^.,;]{3,120})/i,
    /\bdue to\s+([^.,;]{3,120})/i,
    /\bcaused by\s+([^.,;]{3,120})/i,
    /\breason is\s+([^.,;]{3,120})/i,
  ];
  for (const p of patterns) {
    const m = p.exec(text);
    if (m) return m[1].trim();
  }
  return null;
}

export function extractAffectedQty(text: string): number | null {
  const patterns = [
    /(\d[\d,]{2,})\s*[- ]?\s*(?:unit|pc|piece|nos?)/gi,
    /(\d[\d,]{2,})\s*units?\s+(?:order|affected|pending|remaining)/gi,
  ];
  for (const p of patterns) {
    const m = p.exec(text);
    if (m) {
      const n = Number(m[1].replace(/,/g, ""));
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

function extractDeadlineHint(text: string): string | null {
  const weekday = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.exec(text);
  if (weekday) return weekday[1];
  if (/\btomorrow\b/i.test(text)) return "tomorrow";
  if (/\btoday\b/i.test(text)) return "today";
  if (/\bnext week\b/i.test(text)) return "next week";
  if (/\bthis week\b/i.test(text)) return "this week";
  if (/\bend of (?:the )?month\b/i.test(text)) return "end of month";
  return null;
}

function deriveUrgency(
  text: string,
  category: IncidentCategory,
): { level: ExtractedIncident["urgency"]["level"]; reason: string | null } {
  const critical = /\b(line (?:is )?down|full(?:y)? stopped|critical|urgent|immediately|asap|safety)\b/i.test(text);
  const high = /\b(stopped|breakdown|shortage|delay|customer|deadline|tomorrow|today)\b/i.test(text);
  if (critical) {
    return { level: "CRITICAL", reason: "Update signals a critical/urgent situation." };
  }
  if (category === "MACHINE_BREAKDOWN" || high) {
    return { level: "HIGH", reason: "Operational stoppage or near-term deadline mentioned." };
  }
  if (category === "MATERIAL_SHORTAGE" || category === "PRODUCTION_DELAY") {
    return { level: "MEDIUM", reason: "Risk to schedule without an immediate stoppage." };
  }
  return { level: "MEDIUM", reason: null };
}

function deriveDepartment(category: IncidentCategory): ExtractedIncident["department"] {
  switch (category) {
    case "MACHINE_BREAKDOWN":
      return "MAINTENANCE";
    case "MATERIAL_SHORTAGE":
      return "INVENTORY";
    case "QUALITY_ISSUE":
      return "QUALITY";
    case "LABOUR_ISSUE":
    case "PRODUCTION_DELAY":
      return "PRODUCTION";
    default:
      return "PRODUCTION";
  }
}

function buildTitle(text: string, category: IncidentCategory, machineRef: string | null): string {
  const ref = machineRef ? machineRef.replace(/\b\w/g, (c) => c.toUpperCase()) : null;
  switch (category) {
    case "MACHINE_BREAKDOWN":
      return ref ? `${ref} breakdown reported` : "Machine breakdown reported";
    case "MATERIAL_SHORTAGE":
      return "Material shortage reported";
    case "PRODUCTION_DELAY":
      return "Production delay reported";
    case "QUALITY_ISSUE":
      return "Quality issue reported";
    case "LABOUR_ISSUE":
      return "Staffing issue reported";
    default:
      return "Operational issue reported";
  }
}

function buildDescription(text: string, cause: string | null): string {
  const cleaned = text.trim().replace(/\s+/g, " ");
  return cause ? `${cleaned} (reported cause: ${cause})` : cleaned;
}

function missingInfoFor(category: IncidentCategory, text: string): string[] {
  const missing: string[] = [];
  const hasQty = /\b\d[\d,]*\s*(units?|pcs?|pieces?|nos?)/i.test(text);
  const hasDeadline = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|next week)\b/i.test(text);
  if (!hasQty) missing.push("Affected quantity not stated — how many units are impacted?");
  if (!hasDeadline) missing.push("No deadline mentioned — confirm the affected order's delivery date.");
  if (category === "MACHINE_BREAKDOWN" && !/\b(maintenance|technician|repair|inspect)/i.test(text)) {
    missing.push("No maintenance status mentioned — has maintenance been informed?");
  }
  if (category === "MATERIAL_SHORTAGE" && !/\b(purchase|procure|order|supplier|vendor)/i.test(text)) {
    missing.push("No procurement action mentioned — has purchasing been informed?");
  }
  return missing.slice(0, 4);
}

function suggestedActionsFor(category: IncidentCategory): ExtractedIncident["suggestedActions"] {
  switch (category) {
    case "MACHINE_BREAKDOWN":
      return [
        { title: "Create maintenance inspection request", description: "Have maintenance inspect the machine before it returns to production." },
        { title: "Flag affected production orders", description: "Mark orders assigned to this machine as potentially affected." },
        { title: "Check alternative machine availability", description: "Identify another machine of the same category that could absorb the work." },
        { title: "Notify production manager", description: "Inform the production manager about the stoppage and its impact." },
      ];
    case "MATERIAL_SHORTAGE":
      return [
        { title: "Flag affected production orders", description: "Mark orders that consume this material as potentially affected." },
        { title: "Prepare procurement request", description: "Raise a purchase request to replenish the material." },
        { title: "Notify inventory manager", description: "Inform the inventory manager about the stock position." },
      ];
    case "PRODUCTION_DELAY":
      return [
        { title: "Flag affected production orders", description: "Mark the delayed orders as potentially at risk." },
        { title: "Notify production manager", description: "Inform the production manager about the schedule slip." },
      ];
    case "QUALITY_ISSUE":
      return [
        { title: "Create quality inspection task", description: "Have quality inspect the affected batch or process." },
        { title: "Flag affected production orders", description: "Mark orders with suspect output for review." },
        { title: "Notify quality department", description: "Inform the quality inspector." },
      ];
    case "LABOUR_ISSUE":
      return [
        { title: "Review shift staffing", description: "Check staffing for the affected operation and rebalance if needed." },
        { title: "Notify production manager", description: "Inform the production manager about the staffing gap." },
      ];
    default:
      return [
        { title: "Notify production manager", description: "Share the reported update with the production manager." },
      ];
  }
}

export function extractWithRules(text: string): ExtractedIncident {
  const trimmed = text.trim();
  const { category } = classifyCategory(trimmed);
  const cause = extractCause(trimmed);
  const affectedQty = extractAffectedQty(trimmed);
  const deadlineHint = extractDeadlineHint(trimmed);

  // machine reference text (raw phrase only — resolution happens against the DB)
  let machineRef: string | null = null;
  const codeMatch = /\bmachine\s*(?:number|no\.?|num\.?)?\s*(\d{1,2})\b/i.exec(trimmed) ?? /\bm[-\s]?(\d{1,2})\b/i.exec(trimmed);
  if (codeMatch) machineRef = `Machine ${codeMatch[1]}`;
  else if (/\binjection (?:moulding |molding )?press\b/i.test(trimmed)) machineRef = "injection press";
  else if (/\b(?:cnc\s+)?lathe\b/i.test(trimmed)) machineRef = "lathe";
  else if (/\b(?:machining|milling) (?:center|centre)\b/i.test(trimmed)) machineRef = "machining center";
  else if (/\bgrinder\b/i.test(trimmed)) machineRef = "grinder";
  else if (/\bassembly line\b/i.test(trimmed)) machineRef = "assembly line";

  const urgency = deriveUrgency(trimmed, category);
  const missingInfo = missingInfoFor(category, trimmed);

  return {
    category,
    title: buildTitle(trimmed, category, machineRef),
    description: buildDescription(trimmed, cause),
    machineRef,
    cause,
    affectedOrderRefs: [],
    affectedQty,
    deadlineHint,
    department: deriveDepartment(category),
    urgency,
    suggestedActions: suggestedActionsFor(category),
    missingInfo,
    ambiguities: [],
    source: "rules",
  };
}

/**
 * Deterministic entity resolution: maps natural references in a dictated
 * update ("machine 3", "the press", "the 500-unit order for Friday",
 * "20 mm steel rod") onto actual factory records.
 *
 * This is deliberately NOT done by the LLM: matching against the database,
 * scoring candidates and surfacing ambiguity is business logic that must be
 * testable and explainable.
 */
import type { Machine, Material, ProductionOrder } from "@/generated/prisma/client";
import type { MachineRef, OrderRef, ResolutionCandidate, ResolutionResult } from "@/types/domain";
import { daysUntil } from "@/lib/utils";

export function toMachineRef(m: Machine): MachineRef {
  return { id: m.id, code: m.code, name: m.name, category: m.category, status: m.status };
}

export function toOrderRef(o: Pick<ProductionOrder, "id" | "orderNumber" | "productName" | "targetQuantity" | "deadline" | "status">): OrderRef {
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    productName: o.productName,
    targetQuantity: o.targetQuantity,
    deadline: o.deadline.toISOString(),
    status: o.status,
  };
}

const WEEKDAYS: string[] = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** Next occurrence of a weekday name (strictly in the future). */
export function nextWeekday(name: string, from = new Date()): Date | null {
  const idx = WEEKDAYS.indexOf(name.toLowerCase());
  if (idx === -1) return null;
  const d = new Date(from);
  d.setHours(18, 0, 0, 0);
  let diff = (idx - d.getDay() + 7) % 7;
  if (diff === 0) diff = 7;
  d.setDate(d.getDate() + diff);
  return d;
}

/** Words ignored when matching free text against names. */
const STOP_WORDS = new Set([
  "the", "a", "an", "for", "of", "on", "is", "are", "and", "to", "order", "units",
  "unit", "job", "line", "machine", "number", "no",
]);

function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

function normalise(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

// ---------------------------------------------------------------------------
// Machines
// ---------------------------------------------------------------------------

/**
 * Extract machine-ish references from free text, e.g. "Machine 3", "M3",
 * "injection press", "the lathe".
 */
export function extractMachineRefTexts(text: string): string[] {
  const refs = new Set<string>();
  const codePattern = /\bm[-\s]?(\d{1,2})\b/gi;
  for (const m of text.matchAll(codePattern)) refs.add(`M${m[1]}`);
  const namedPattern = /\bmachine\s*(?:number|no\.?|num\.?)?\s*(\d{1,2})\b/gi;
  for (const m of text.matchAll(namedPattern)) refs.add(`M${m[1]}`);
  // Category keywords found in text (e.g. "injection press", "lathe")
  const categoryKeywords = ["injection press", "moulding press", "molding press", "press", "lathe", "milling", "machining center", "machining centre", "grinder", "assembly line", "cnc"];
  for (const kw of categoryKeywords) {
    if (text.toLowerCase().includes(kw)) refs.add(kw);
  }
  return [...refs];
}

export function resolveMachine(
  text: string,
  machines: Machine[],
): ResolutionResult<MachineRef> | null {
  const refs = extractMachineRefTexts(text);
  if (refs.length === 0) return null;

  const scored = new Map<string, ResolutionCandidate<MachineRef>>();
  const addCandidate = (machine: Machine, confidence: number, reason: string) => {
    const key = machine.id;
    const prev = scored.get(key);
    if (!prev || prev.confidence < confidence) {
      scored.set(key, { entity: toMachineRef(machine), confidence, matchReason: reason });
    } else if (prev && reason) {
      prev.matchReason += `; ${reason}`;
    }
  };

  for (const ref of refs) {
    const codeMatch = /^M(\d{1,2})$/i.exec(ref);
    if (codeMatch) {
      const code = `M${codeMatch[1]}`;
      const exact = machines.filter((m) => m.code.toUpperCase() === code.toUpperCase());
      for (const m of exact) addCandidate(m, 0.95, `matches machine code ${m.code}`);
      continue;
    }
    // Free-text keyword: match against name and category tokens
    const refTokens = tokens(ref);
    for (const m of machines) {
      const name = normalise(m.name);
      const category = normalise(m.category);
      let score = 0;
      let reason = "";
      if (name.includes(normalise(ref)) || normalise(ref).includes(category) && category.length > 3) {
        score = 0.7;
        reason = `name/category contains “${ref}”`;
      } else {
        const matched = refTokens.filter(
          (t) => name.includes(t) || category.includes(t),
        );
        if (matched.length > 0) {
          score = Math.min(0.6, 0.3 + 0.15 * matched.length);
          reason = `matches ${matched.join(", ")} in “${m.name}”`;
        }
      }
      if (score > 0) addCandidate(m, score, reason);
    }
  }

  const candidates = [...scored.values()].sort((a, b) => b.confidence - a.confidence);
  const strong = candidates.filter((c) => c.confidence >= 0.5);
  if (strong.length === 0) return { candidates: [], outcome: "none" };
  if (strong.length === 1) return { candidates: strong, outcome: "unique" };
  // Multiple strong candidates of different machines → ambiguous unless one dominates.
  if (strong[0].confidence - strong[1].confidence >= 0.3) {
    return { candidates: [strong[0]], outcome: "unique" };
  }
  return { candidates: strong, outcome: "ambiguous" };
}

// ---------------------------------------------------------------------------
// Production orders
// ---------------------------------------------------------------------------

export interface OrderMatchContext {
  /** e.g. "500-unit order", "order for 500" */
  quantityHint: number | null;
  /** e.g. "friday", "next week" */
  deadlineHint: string | null;
  deadlineDate: Date | null;
}

export function extractOrderHints(text: string): OrderMatchContext {
  let quantityHint: number | null = null;
  const qtyPatterns = [
    /(\d[\d,]{2,})\s*[- ]?\s*(?:unit|pc|piece|nos?)\b/gi,
    /order\s+(?:of|for)\s+(\d[\d,]{2,})/gi,
  ];
  for (const p of qtyPatterns) {
    for (const m of text.matchAll(p)) {
      const n = Number(m[1].replace(/,/g, ""));
      if (Number.isFinite(n) && n >= 10) quantityHint = n;
    }
  }

  let deadlineHint: string | null = null;
  let deadlineDate: Date | null = null;
  const weekday = /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i.exec(text);
  if (weekday) {
    deadlineHint = weekday[1];
    deadlineDate = nextWeekday(weekday[1]);
  }
  if (/\btomorrow\b/i.test(text)) {
    deadlineHint = "tomorrow";
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(18, 0, 0, 0);
    deadlineDate = d;
  } else if (/\bnext week\b/i.test(text) && !weekday) {
    deadlineHint = "next week";
    const d = new Date();
    d.setDate(d.getDate() + 7);
    d.setHours(18, 0, 0, 0);
    deadlineDate = d;
  }

  return { quantityHint, deadlineHint, deadlineDate };
}

/** Product-name-ish phrases: quoted spans or known product tokens. */
function productCandidateSpans(text: string): string[] {
  const spans: string[] = [];
  for (const m of text.matchAll(/"([^"]{3,60})"/g)) spans.push(m[1]);
  // "X-unit order for Friday" / "order for <product>" / "the <product> order"
  for (const m of text.matchAll(/\border\s+for\s+(?:the\s+)?([a-z][a-z0-9\s-]{2,40})/gi)) {
    spans.push(m[1].trim());
  }
  for (const m of text.matchAll(/\bthe\s+([a-z][a-z0-9\s-]{2,40}?)\s+order\b/gi)) {
    spans.push(m[1].trim());
  }
  return spans;
}

export function resolveOrders(
  text: string,
  orders: ProductionOrder[],
): { ref: string; resolution: ResolutionResult<OrderRef> }[] {
  const hints = extractOrderHints(text);
  const results: { ref: string; resolution: ResolutionResult<OrderRef> }[] = [];
  const usedOrderIds = new Set<string>();

  const scoreOrder = (o: ProductionOrder): { score: number; reason: string } => {
    let score = 0;
    const reasons: string[] = [];
    // explicit order number
    const numMatch = new RegExp(`\\b${o.orderNumber}\\b`, "i").exec(text);
    if (numMatch) return { score: 1, reason: `explicit order number ${o.orderNumber}` };
    const shortNum = o.orderNumber.replace(/^PO-?/i, "");
    if (new RegExp(`\\b${shortNum}\\b`).test(text)) {
      return { score: 0.95, reason: `order number ${shortNum}` };
    }
    // product tokens
    const productTokens = tokens(o.productName);
    const textLower = normalise(text);
    const matchedTokens = productTokens.filter((t) => textLower.includes(normalise(t)));
    if (matchedTokens.length > 0) {
      const frac = matchedTokens.length / Math.max(1, productTokens.length);
      score = Math.max(score, 0.4 + 0.4 * frac);
      reasons.push(`product “${o.productName}” (${matchedTokens.join(", ")})`);
    }
    // quantity hint
    if (hints.quantityHint !== null && o.targetQuantity === hints.quantityHint) {
      score = Math.max(score, 0.75);
      reasons.push(`target quantity ${o.targetQuantity}`);
    }
    // deadline hint
    if (hints.deadlineDate) {
      const diffDays = Math.abs(
        (o.deadline.getTime() - hints.deadlineDate.getTime()) / (24 * 3600 * 1000),
      );
      if (diffDays <= 1) {
        score = Math.max(score, 0.65);
        reasons.push(`deadline ${hints.deadlineHint}`);
      }
    }
    return { score, reason: reasons.join("; ") };
  };

  // 1. explicit product spans (e.g. "order for brake caliper housing")
  const spans = productCandidateSpans(text);
  for (const span of spans) {
    const spanTokens = tokens(span);
    if (spanTokens.length === 0) continue;
    const candidates = new Map<string, ResolutionCandidate<OrderRef>>();
    for (const o of orders) {
      const nameNorm = normalise(o.productName);
      const matched = spanTokens.filter((t) => nameNorm.includes(normalise(t)));
      if (matched.length > 0) {
        const conf = Math.min(0.9, 0.4 + 0.25 * matched.length);
        candidates.set(o.id, {
          entity: toOrderRef(o),
          confidence: conf,
          matchReason: `product name matches “${span}”`,
        });
      }
    }
    const list = [...candidates.values()].sort((a, b) => b.confidence - a.confidence);
    const strong = list.filter((c) => c.confidence >= 0.5);
    if (strong.length === 1) {
      results.push({ ref: span, resolution: { candidates: strong, outcome: "unique" } });
      usedOrderIds.add(strong[0].entity.id);
    } else if (strong.length > 1) {
      results.push({ ref: span, resolution: { candidates: strong, outcome: "ambiguous" } });
    } else if (list.length > 0) {
      results.push({ ref: span, resolution: { candidates: list, outcome: "ambiguous" } });
    }
  }

  // 2. quantity + deadline hints (e.g. "the 500-unit order for Friday")
  if (hints.quantityHint !== null || hints.deadlineDate) {
    const candidates = new Map<string, ResolutionCandidate<OrderRef>>();
    for (const o of orders) {
      if (usedOrderIds.has(o.id)) continue;
      const { score, reason } = scoreOrder(o);
      if (score >= 0.65) {
        candidates.set(o.id, { entity: toOrderRef(o), confidence: score, matchReason: reason });
      }
    }
    const list = [...candidates.values()].sort((a, b) => b.confidence - a.confidence);
    if (list.length > 0) {
      const ref = [
        hints.quantityHint !== null ? `${hints.quantityHint}-unit` : null,
        hints.deadlineHint ? `deadline ${hints.deadlineHint}` : null,
      ]
        .filter(Boolean)
        .join(", ");
      const strong = list.filter((c) => c.confidence >= 0.75);
      if (strong.length === 1) {
        results.push({ ref: `order (${ref})`, resolution: { candidates: strong, outcome: "unique" } });
        usedOrderIds.add(strong[0].entity.id);
      } else {
        results.push({
          ref: `order (${ref})`,
          resolution: { candidates: list, outcome: strong.length > 1 ? "ambiguous" : "ambiguous" },
        });
      }
    }
  }

  // 3. explicit order numbers anywhere in text (dedup)
  for (const o of orders) {
    if (usedOrderIds.has(o.id)) continue;
    const { score, reason } = scoreOrder(o);
    if (score >= 0.95) {
      results.push({ ref: o.orderNumber, resolution: { candidates: [{ entity: toOrderRef(o), confidence: score, matchReason: reason }], outcome: "unique" } });
      usedOrderIds.add(o.id);
    }
  }

  return results;
}

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

export function resolveMaterial(
  text: string,
  materials: Material[],
): ResolutionResult<Material> | null {
  const candidates = new Map<string, ResolutionCandidate<Material>>();
  for (const mat of materials) {
    const nameNorm = normalise(mat.name);
    const matTokens = tokens(mat.name);
    const matched = matTokens.filter((t) => text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").includes(t));
    const codeMatch = new RegExp(`\\b${mat.code}\\b`, "i").test(text);
    if (codeMatch) {
      candidates.set(mat.id, { entity: mat, confidence: 1, matchReason: `material code ${mat.code}` });
    } else if (matched.length >= 1 && nameNorm.length > 3) {
      // require at least one distinctive token (>=4 chars) or two tokens
      const distinctive = matched.filter((t) => t.length >= 4);
      if (distinctive.length >= 1 || matched.length >= 2) {
        const conf = Math.min(0.85, 0.45 + 0.2 * matched.length);
        candidates.set(mat.id, {
          entity: mat,
          confidence: conf,
          matchReason: `matches ${matched.join(", ")}`,
        });
      }
    }
  }
  const list = [...candidates.values()].sort((a, b) => b.confidence - a.confidence);
  const strong = list.filter((c) => c.confidence >= 0.5);
  if (strong.length === 1) return { candidates: strong, outcome: "unique" };
  if (strong.length > 1) return { candidates: strong, outcome: "ambiguous" };
  if (list.length > 0) return { candidates: list, outcome: "ambiguous" };
  return null;
}

/** Human-readable deadline delta for UI copy. */
export function describeDeadline(iso: string): string {
  const d = daysUntil(iso);
  if (d < 0) return `${-d} day${-d === 1 ? "" : "s"} overdue`;
  if (d === 0) return "due today";
  if (d === 1) return "due tomorrow";
  return `due in ${d} days`;
}

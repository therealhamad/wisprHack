import { z } from "zod";
import { DEPARTMENTS, INCIDENT_CATEGORIES, PRIORITIES } from "@/config/domain";
import type { ExtractedIncident } from "@/types/domain";

/**
 * Strict schema for AI output. Every model response is validated here before
 * it touches the database or the UI.
 */
export const extractedIncidentSchema = z.object({
  category: z.enum(INCIDENT_CATEGORIES),
  title: z.string().min(3).max(120),
  description: z.string().min(3).max(2000),
  machineRef: z.string().max(120).nullable(),
  cause: z.string().max(300).nullable(),
  affectedOrderRefs: z.array(z.string().max(120)).max(10),
  affectedQty: z.number().int().nonnegative().nullable(),
  deadlineHint: z.string().max(60).nullable(),
  department: z.enum(DEPARTMENTS).nullable(),
  urgency: z.object({
    level: z.enum(PRIORITIES),
    reason: z.string().max(300).nullable(),
  }),
  suggestedActions: z
    .array(
      z.object({
        title: z.string().min(3).max(120),
        description: z.string().min(3).max(500),
      }),
    )
    .max(8),
  missingInfo: z.array(z.string().max(200)).max(8),
  ambiguities: z.array(z.string().max(200)).max(8),
});

export type ExtractedIncidentRaw = z.infer<typeof extractedIncidentSchema>;

/** Coerce validated raw output into the domain type. */
export function toExtractedIncident(raw: ExtractedIncidentRaw, source: "llm" | "rules"): ExtractedIncident {
  return { ...raw, source };
}

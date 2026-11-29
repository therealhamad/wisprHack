"use server";

/**
 * Server actions for the incident workflow. All mutations validate input
 * server-side; the client never submits approval states directly.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  INCIDENT_CATEGORIES,
  INCIDENT_STATUSES,
  PRIORITIES,
} from "@/config/domain";
import {
  prepareIncidentDraft,
  createIncident,
  changeIncidentStatus,
  IncidentValidationError,
} from "@/services/incident-service";
import { decideAction, completeAction } from "@/services/action-service";
import type { ExtractedIncident, IncidentDraft } from "@/types/domain";

export interface DraftResponse {
  ok: boolean;
  draft?: IncidentDraft;
  degraded?: boolean;
  error?: string;
}

const dictatedTextSchema = z.string().trim().min(15, "Please dictate a longer update (at least 15 characters).").max(4000);

export async function extractIncidentDraftAction(text: string): Promise<DraftResponse> {
  const parsed = dictatedTextSchema.safeParse(text);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }
  try {
    const { draft, degraded, extractionError } = await prepareIncidentDraft(parsed.data);
    return { ok: true, draft, degraded, error: extractionError };
  } catch (err) {
    console.error("[actions] draft preparation failed:", err);
    return { ok: false, error: "Could not process the update. Please try again." };
  }
}

const extractedSchema = z.object({
  category: z.enum(INCIDENT_CATEGORIES),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(3).max(2000),
  machineRef: z.string().nullable(),
  cause: z.string().nullable(),
  affectedOrderRefs: z.array(z.string()),
  affectedQty: z.number().int().nonnegative().nullable(),
  deadlineHint: z.string().nullable(),
  department: z.enum(["PRODUCTION", "MAINTENANCE", "INVENTORY", "QUALITY", "MANAGEMENT"]).nullable(),
  urgency: z.object({ level: z.enum(PRIORITIES), reason: z.string().nullable() }),
  suggestedActions: z.array(z.object({ title: z.string(), description: z.string() })),
  missingInfo: z.array(z.string()),
  ambiguities: z.array(z.string()),
  source: z.enum(["llm", "rules"]),
});

const createSchema = z.object({
  originalUpdate: z.string().trim().min(15).max(4000),
  extraction: extractedSchema,
  machineId: z.string().nullable(),
  orderLinks: z.array(z.object({ orderId: z.string(), note: z.string().nullable() })).max(10),
  reportedById: z.string().nullable(),
});

export interface CreateResponse {
  ok: boolean;
  error?: string;
  incidentId?: string;
}

export async function createIncidentAction(input: unknown): Promise<CreateResponse> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid incident data." };
  }
  try {
    const incident = await createIncident(parsed.data as {
      originalUpdate: string;
      extraction: ExtractedIncident;
      machineId: string | null;
      orderLinks: { orderId: string; note: string | null }[];
      reportedById: string | null;
    });
    revalidatePath("/");
    revalidatePath("/incidents");
    revalidatePath("/handover");
    return { ok: true, incidentId: incident.id };
  } catch (err) {
    if (err instanceof IncidentValidationError) {
      return { ok: false, error: err.message };
    }
    console.error("[actions] incident creation failed:", err);
    return { ok: false, error: "Saving the incident failed. Please try again." };
  }
}

const decisionSchema = z.object({
  actionId: z.string().min(1),
  decision: z.enum(["APPROVED", "REJECTED"]),
  actor: z.string().trim().min(1).max(80),
  edited: z
    .object({
      title: z.string().trim().min(3).max(120).optional(),
      description: z.string().trim().min(3).max(500).optional(),
      assigneeId: z.string().nullable().optional(),
    })
    .optional(),
});

export async function decideActionAction(input: unknown): Promise<{ ok: boolean; error?: string; effectSummary?: string }> {
  const parsed = decisionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid action decision." };
  const result = await decideAction(
    parsed.data.actionId,
    parsed.data.decision,
    parsed.data.actor,
    parsed.data.edited,
  );
  revalidatePath("/");
  revalidatePath("/incidents");
  revalidatePath("/handover");
  return result;
}

export async function completeActionAction(actionId: string, actor: string): Promise<{ ok: boolean; error?: string }> {
  if (!actionId.trim() || !actor.trim()) return { ok: false, error: "Invalid input." };
  const result = await completeAction(actionId, actor);
  revalidatePath("/");
  revalidatePath("/incidents");
  return result;
}

const statusSchema = z.object({
  incidentId: z.string().min(1),
  newStatus: z.enum(INCIDENT_STATUSES),
  actor: z.string().trim().min(1).max(80),
  resolutionNotes: z.string().trim().max(2000).optional(),
});

export async function changeIncidentStatusAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid status change." };
  const result = await changeIncidentStatus(
    parsed.data.incidentId,
    parsed.data.newStatus,
    parsed.data.actor,
    { resolutionNotes: parsed.data.resolutionNotes },
  );
  revalidatePath("/");
  revalidatePath("/incidents");
  revalidatePath(`/incidents/${parsed.data.incidentId}`);
  revalidatePath("/handover");
  return result;
}

export async function redirectToIncident(incidentId: string): Promise<never> {
  redirect(`/incidents/${incidentId}`);
}

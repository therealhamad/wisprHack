/**
 * Domain vocabulary shared across services, UI and validation.
 * SQLite has no Prisma enums, so these string unions are the single
 * source of truth and are enforced with Zod at every boundary.
 */

export const MACHINE_STATUSES = [
  "OPERATIONAL",
  "IDLE",
  "UNDER_MAINTENANCE",
  "DOWN",
  "RETIRED",
] as const;
export type MachineStatus = (typeof MACHINE_STATUSES)[number];

export const ORDER_STATUSES = [
  "PLANNED",
  "IN_PROGRESS",
  "ON_HOLD",
  "AT_RISK",
  "COMPLETED",
  "CANCELLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const INCIDENT_CATEGORIES = [
  "MACHINE_BREAKDOWN",
  "MATERIAL_SHORTAGE",
  "PRODUCTION_DELAY",
  "QUALITY_ISSUE",
  "LABOUR_ISSUE",
  "GENERAL",
] as const;
export type IncidentCategory = (typeof INCIDENT_CATEGORIES)[number];

export const INCIDENT_STATUSES = [
  "NEW",
  "UNDER_REVIEW",
  "ACTION_REQUIRED",
  "IN_PROGRESS",
  "RESOLVED",
] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

/** Allowed incident status transitions (enforced by incident-service). */
export const INCIDENT_STATUS_TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  NEW: ["UNDER_REVIEW", "ACTION_REQUIRED", "IN_PROGRESS", "RESOLVED"],
  UNDER_REVIEW: ["ACTION_REQUIRED", "IN_PROGRESS", "RESOLVED"],
  ACTION_REQUIRED: ["IN_PROGRESS", "RESOLVED"],
  IN_PROGRESS: ["RESOLVED", "ACTION_REQUIRED"],
  RESOLVED: [],
};

/** Pure transition guard used by the incident service. */
export function canTransitionIncidentStatus(from: IncidentStatus, to: IncidentStatus): boolean {
  return (INCIDENT_STATUS_TRANSITIONS[from] ?? []).includes(to);
}

export const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const APPROVAL_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const EXECUTION_STATUSES = ["OPEN", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;
export type ExecutionStatus = (typeof EXECUTION_STATUSES)[number];

export const DEPARTMENTS = [
  "PRODUCTION",
  "MAINTENANCE",
  "INVENTORY",
  "QUALITY",
  "MANAGEMENT",
] as const;
export type Department = (typeof DEPARTMENTS)[number];

/** Deterministic state changes an approved action may apply. */
export const ACTION_EFFECT_TYPES = [
  "SET_MACHINE_UNDER_MAINTENANCE",
  "SET_MACHINE_DOWN",
  "SET_MACHINE_OPERATIONAL",
  "FLAG_ORDER_AT_RISK",
  "PUT_ORDER_ON_HOLD",
  "RESUME_ORDER",
  "REASSIGN_ORDER",
  "LOG_NOTIFICATION",
] as const;
export type ActionEffectType = (typeof ACTION_EFFECT_TYPES)[number];

export const CATEGORY_LABELS: Record<IncidentCategory, string> = {
  MACHINE_BREAKDOWN: "Machine breakdown",
  MATERIAL_SHORTAGE: "Material shortage",
  PRODUCTION_DELAY: "Production delay",
  QUALITY_ISSUE: "Quality issue",
  LABOUR_ISSUE: "Labour / staffing",
  GENERAL: "General operational",
};

export const STATUS_LABELS: Record<string, string> = {
  ...Object.fromEntries(MACHINE_STATUSES.map((s) => [s, s.replace(/_/g, " ").toLowerCase()])),
  ...Object.fromEntries(ORDER_STATUSES.map((s) => [s, s.replace(/_/g, " ").toLowerCase()])),
  ...Object.fromEntries(INCIDENT_STATUSES.map((s) => [s, s.replace(/_/g, " ").toLowerCase()])),
};

export const APP_NAME = "Floorpulse";
export const APP_TAGLINE = "Voice-first operations coordination";

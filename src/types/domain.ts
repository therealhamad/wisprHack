import type {
  ActionEffectType,
  Department,
  IncidentCategory,
  Priority,
} from "@/config/domain";

/** The kind of evidence backing a displayed value. */
export type EvidenceKind = "confirmed" | "reported" | "derived" | "recommended" | "unknown";

/** A value together with the kind of evidence backing it. */
export interface Evidenced<T> {
  kind: EvidenceKind;
  value: T | null;
  note?: string;
}

export interface MachineRef {
  id: string;
  code: string;
  name: string;
  category: string;
  status: string;
}

export interface OrderRef {
  id: string;
  orderNumber: string;
  productName: string;
  targetQuantity: number;
  deadline: string;
  status: string;
}

/** One candidate entity produced by entity resolution. */
export interface ResolutionCandidate<T> {
  entity: T;
  confidence: number; // 0..1
  matchReason: string;
}

export interface ResolutionResult<T> {
  candidates: ResolutionCandidate<T>[];
  /** "unique" = one clear match, "ambiguous" = several, "none" = unresolved. */
  outcome: "unique" | "ambiguous" | "none";
}

/** Raw structured output of the AI/extraction layer (validated by Zod). */
export interface ExtractedIncident {
  category: IncidentCategory;
  title: string;
  description: string;
  machineRef: string | null;
  cause: string | null;
  affectedOrderRefs: string[];
  affectedQty: number | null;
  deadlineHint: string | null;
  department: Department | null;
  urgency: { level: Priority; reason: string | null };
  suggestedActions: { title: string; description: string }[];
  missingInfo: string[];
  ambiguities: string[];
  source: "llm" | "rules";
}

/** Draft shown on the review screen: extraction + resolution side by side. */
export interface IncidentDraft {
  extraction: ExtractedIncident;
  machineResolution: ResolutionResult<MachineRef> | null;
  orderResolutions: {
    ref: string;
    resolution: ResolutionResult<OrderRef>;
  }[];
  /** Order ids pre-selected for linking (unique matches only). */
  suggestedOrderIds: string[];
  /** Machine id pre-selected (unique matches only). */
  suggestedMachineId: string | null;
}

export interface AffectedOrderImpact {
  orderId: string;
  orderNumber: string;
  productName: string;
  customerName: string | null;
  status: string;
  targetQuantity: number;
  completedQuantity: number;
  remainingQuantity: number;
  deadline: string;
  daysUntilDeadline: number | null;
  deadlineRisk: "at_risk" | "watch" | "ok" | "unknown";
  assignedMachine: { id: string; code: string; name: string; status: string } | null;
  linkNote: string | null;
  materialShortfalls: {
    materialId: string;
    materialName: string;
    unit: string;
    requiredForRemaining: number;
    available: number;
    shortfall: number;
  }[];
}

export interface AlternativeMachine {
  machine: MachineRef;
  loadNote: string;
  usable: boolean;
  usabilityNote: string;
}

export interface MaterialImpact {
  materialId: string;
  code: string;
  name: string;
  unit: string;
  available: number;
  reorderLevel: number;
  belowReorder: boolean;
  note: string;
}

export interface RiskItem {
  severity: "high" | "medium" | "low";
  statement: string;
  basis: string;
}

export interface ImpactAssessment {
  category: IncidentCategory;
  machine: (MachineRef & { lastMaintenanceAt: string | null; nextMaintenanceDue: string | null }) | null;
  machineNote: string | null;
  affectedOrders: AffectedOrderImpact[];
  alternativeMachines: AlternativeMachine[];
  materials: MaterialImpact[];
  risks: RiskItem[];
  unknowns: string[];
  consequences: string[];
}

export interface ActionEffectPayload {
  machineId?: string;
  orderIds?: string[];
  orderId?: string;
  targetMachineId?: string;
  message?: string;
}

export interface RecommendedActionView {
  id: string;
  incidentId: string;
  title: string;
  description: string;
  reason: string;
  department: Department | null;
  priority: Priority;
  approvalStatus: string;
  executionStatus: string;
  effectType: ActionEffectType | null;
  assignee: { id: string; name: string; role: string } | null;
  createdAt: string;
  approvedAt: string | null;
  completedAt: string | null;
  effectSummary?: string | null;
}

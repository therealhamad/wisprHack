import { Badge, type BadgeTone } from "@/components/ui/badge";

/**
 * Maps every domain status to a badge tone. Single source of truth for
 * status colour semantics across the app.
 */
const STATUS_TONES: Record<string, BadgeTone> = {
  // machines
  OPERATIONAL: "ok",
  IDLE: "neutral",
  UNDER_MAINTENANCE: "warn",
  DOWN: "danger",
  RETIRED: "neutral",
  // orders
  PLANNED: "neutral",
  IN_PROGRESS: "info",
  ON_HOLD: "warn",
  COMPLETED: "ok",
  CANCELLED: "neutral",
  // incidents
  NEW: "info",
  UNDER_REVIEW: "info",
  ACTION_REQUIRED: "warn",
  RESOLVED: "ok",
  // actions
  PENDING: "warn",
  APPROVED: "ok",
  REJECTED: "danger",
  OPEN: "neutral",
  CANCELLED_ACTION: "neutral",
  // priorities
  LOW: "neutral",
  MEDIUM: "info",
  HIGH: "warn",
  CRITICAL: "danger",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const tone = STATUS_TONES[status] ?? "neutral";
  return (
    <Badge tone={tone} className={className}>
      {status.replace(/_/g, " ").toLowerCase()}
    </Badge>
  );
}

export function PriorityBadge({ priority, className }: { priority: string; className?: string }) {
  const tone = STATUS_TONES[priority] ?? "neutral";
  return (
    <Badge tone={tone} className={className}>
      {priority.toLowerCase()} priority
    </Badge>
  );
}

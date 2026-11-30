import { Badge, type BadgeTone } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Dot colour per status — the shared operational state language. */
const STATUS_DOTS: Record<string, string> = {
  OPERATIONAL: "bg-ok",
  IDLE: "bg-faint",
  UNDER_MAINTENANCE: "bg-warn",
  DOWN: "bg-danger",
  RETIRED: "bg-faint",
  PLANNED: "bg-faint",
  IN_PROGRESS: "bg-accent",
  ON_HOLD: "bg-warn",
  AT_RISK: "bg-danger",
  COMPLETED: "bg-ok",
  NEW: "bg-accent",
  UNDER_REVIEW: "bg-accent",
  ACTION_REQUIRED: "bg-warn",
  RESOLVED: "bg-ok",
  PENDING: "bg-warn",
  APPROVED: "bg-ok",
  REJECTED: "bg-danger",
  OPEN: "bg-faint",
  LOW: "bg-faint",
  MEDIUM: "bg-accent",
  HIGH: "bg-warn",
  CRITICAL: "bg-danger",
};

const STATUS_TONES: Record<string, BadgeTone> = {
  OPERATIONAL: "ok",
  IDLE: "neutral",
  UNDER_MAINTENANCE: "warn",
  DOWN: "danger",
  RETIRED: "neutral",
  PLANNED: "neutral",
  IN_PROGRESS: "info",
  ON_HOLD: "warn",
  AT_RISK: "danger",
  COMPLETED: "ok",
  CANCELLED: "neutral",
  NEW: "info",
  UNDER_REVIEW: "info",
  ACTION_REQUIRED: "warn",
  RESOLVED: "ok",
  PENDING: "warn",
  APPROVED: "ok",
  REJECTED: "danger",
  OPEN: "neutral",
  LOW: "neutral",
  MEDIUM: "info",
  HIGH: "warn",
  CRITICAL: "danger",
};

/** Status indicator: coloured dot + lowercase label. */
export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const dot = STATUS_DOTS[status] ?? "bg-faint";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] font-medium text-foreground",
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dot)} />
      {status.replace(/_/g, " ").toLowerCase()}
    </span>
  );
}

/** Badge variant for dense table cells. */
export function StatusPill({ status, className }: { status: string; className?: string }) {
  const tone = STATUS_TONES[status] ?? "neutral";
  return (
    <Badge tone={tone} className={className}>
      <span className={cn("h-1.5 w-1.5 rounded-full", STATUS_DOTS[status] ?? "bg-faint")} />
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

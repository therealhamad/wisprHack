import { Badge, type BadgeTone } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/**
 * Evidence badges implement the "never invent operational facts" principle:
 * every displayed value is labelled as confirmed (from records), reported
 * (by the supervisor), derived (computed by the app), recommended (AI) or
 * unknown (missing).
 */
export type EvidenceKind = "confirmed" | "reported" | "derived" | "recommended" | "unknown";

const KIND_META: Record<EvidenceKind, { label: string; tone: BadgeTone }> = {
  confirmed: { label: "From records", tone: "ok" },
  reported: { label: "Reported", tone: "info" },
  derived: { label: "Computed", tone: "neutral" },
  recommended: { label: "AI suggestion", tone: "warn" },
  unknown: { label: "Unknown", tone: "neutral" },
};

export function EvidenceBadge({ kind, className }: { kind: EvidenceKind; className?: string }) {
  const meta = KIND_META[kind];
  return (
    <Badge tone={meta.tone} className={cn("uppercase tracking-wide text-[10px]", className)}>
      {meta.label}
    </Badge>
  );
}

export function EvidenceValue({
  kind,
  children,
  className,
}: {
  kind: EvidenceKind;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <span className={cn(kind === "unknown" && "italic text-muted")}>{children}</span>
      <EvidenceBadge kind={kind} />
    </span>
  );
}

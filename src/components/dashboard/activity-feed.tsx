import {
  CheckCircle2,
  ClipboardCheck,
  Cog,
  Mic,
  PackageSearch,
  ShieldCheck,
  ArrowLeftRight,
} from "lucide-react";
import { cn, formatRelative } from "@/lib/utils";

export interface ActivityEvent {
  id: string;
  actor: string;
  action: string;
  createdAt: Date | string;
  incidentCode: string | null;
  newState: string | null;
}

/** Icon + tone per event kind, derived from the logged action text. */
function classify(action: string): { Icon: typeof Mic; tone: string } {
  const a = action.toLowerCase();
  if (a.includes("reported via dictated")) return { Icon: Mic, tone: "text-accent bg-accent-soft" };
  if (a.includes("approved action")) return { Icon: ShieldCheck, tone: "text-ok bg-ok-soft" };
  if (a.includes("rejected action")) return { Icon: ClipboardCheck, tone: "text-danger bg-danger-soft" };
  if (a.includes("status changed") || a.includes("resolved")) return { Icon: CheckCircle2, tone: "text-ok bg-ok-soft" };
  if (a.includes("reassign")) return { Icon: ArrowLeftRight, tone: "text-warn bg-warn-soft" };
  if (a.includes("machine")) return { Icon: Cog, tone: "text-muted bg-unknown-soft" };
  return { Icon: PackageSearch, tone: "text-muted bg-unknown-soft" };
}

/** Chronological operational activity feed with typed icons. */
export function ActivityFeed({ events, className }: { events: ActivityEvent[]; className?: string }) {
  return (
    <ol className={cn("space-y-0", className)}>
      {events.map((e, i) => {
        const { Icon, tone } = classify(e.action);
        return (
          <li key={e.id} className="relative flex gap-3 pb-3 last:pb-0">
            {i < events.length - 1 ? (
              <span className="absolute left-[11px] top-6 bottom-0 w-px bg-line" aria-hidden />
            ) : null}
            <span className={cn("z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line", tone)}>
              <Icon size={12} />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="font-mono text-[10px] uppercase tracking-wide text-faint">
                {formatRelative(e.createdAt)}
                {e.incidentCode ? ` · ${e.incidentCode}` : ""}
                {e.newState ? ` · ${e.newState.replace(/_/g, " ").toLowerCase()}` : ""}
              </p>
              <p className="mt-0.5 text-[13px] leading-snug">
                <span className="font-medium">{e.actor}</span>{" "}
                <span className="text-muted">{e.action}</span>
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

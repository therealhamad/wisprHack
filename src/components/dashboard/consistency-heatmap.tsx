import { cn } from "@/lib/utils";
import type { HeatmapCell } from "@/services/dashboard-gamification";

const LEVELS = ["bg-unknown-soft", "bg-ok/25", "bg-ok/50", "bg-ok/75", "bg-ok"] as const;

function levelFor(count: number): number {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count === 2) return 2;
  if (count <= 4) return 3;
  return 4;
}

/**
 * GitHub-style consistency heatmap over incident resolutions.
 * Metric is limited to what the database actually records; the caption
 * states which operational metrics are not tracked yet.
 */
export function ConsistencyHeatmap({ cells }: { cells: HeatmapCell[] }) {
  const weeks: HeatmapCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  const totalResolved = cells.reduce((s, c) => s + c.resolved, 0);
  const activeDays = cells.filter((c) => c.resolved > 0).length;

  return (
    <div>
      <div className="flex gap-[3px] overflow-x-auto pb-1">
        {weeks.map((week, wi) => (
          <div key={wi} className="flex flex-col gap-[3px]">
            {week.map((cell) => {
              const d = new Date(`${cell.date}T00:00:00`);
              const label = `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}: ${cell.resolved} resolved, ${cell.reported} reported`;
              return (
                <span
                  key={cell.date}
                  title={label}
                  aria-label={label}
                  className={cn("h-3.5 w-3.5 rounded-[3px] border border-black/[0.04]", LEVELS[levelFor(cell.resolved)])}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between text-[11px] text-muted">
        <span>
          {totalResolved} incident{totalResolved === 1 ? "" : "s"} resolved across {activeDays} active day
          {activeDays === 1 ? "" : "s"}
        </span>
        <span className="flex items-center gap-1">
          less
          {LEVELS.map((l, i) => (
            <span key={i} className={cn("h-2.5 w-2.5 rounded-[2px] border border-black/[0.04]", l)} />
          ))}
          more
        </span>
      </div>
      <p className="mt-2 rounded-md bg-surface-sunken px-3 py-2 text-[11px] leading-relaxed text-muted">
        Heatmap covers incident resolution only. Shift handovers, on-time delivery and daily output
        are not recorded yet, so they are not shown rather than estimated.
      </p>
    </div>
  );
}

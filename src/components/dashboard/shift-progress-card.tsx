import { Card, CardContent, CardDescription, CardHeader, CardKicker, CardTitle } from "@/components/ui/card";

export interface ShiftProgressData {
  totalTarget: number;
  totalCompleted: number;
  activeOrderCount: number;
}

/**
 * Aggregate production progress across all active orders, rendered as a ring.
 * Honest scope note: the database records cumulative order quantities, not
 * per-shift production logs — the caption says so explicitly.
 */
export function ShiftProgressCard({ data }: { data: ShiftProgressData }) {
  const pct = data.totalTarget > 0 ? Math.min(100, Math.round((data.totalCompleted / data.totalTarget) * 100)) : 0;
  const remaining = Math.max(0, data.totalTarget - data.totalCompleted);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const dash = (pct / 100) * circumference;

  return (
    <Card>
      <CardHeader>
        <div>
          <CardKicker>Production situation</CardKicker>
          <CardTitle>Order completion</CardTitle>
          <CardDescription>
            Across {data.activeOrderCount} active order{data.activeOrderCount === 1 ? "" : "s"} — cumulative
            quantities, not shift-level output.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex items-center gap-5 pt-2">
        <svg width="128" height="128" viewBox="0 0 128 128" role="img" aria-label={`${pct}% of active order quantity complete`}>
          <circle cx="64" cy="64" r={radius} fill="none" stroke="var(--color-unknown-soft)" strokeWidth="10" />
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference}`}
            transform="rotate(-90 64 64)"
            className="transition-[stroke-dasharray] duration-700"
          />
          <text x="64" y="60" textAnchor="middle" className="fill-foreground font-mono" fontSize="24" fontWeight="600">
            {pct}%
          </text>
          <text x="64" y="80" textAnchor="middle" className="fill-faint" fontSize="10">
            complete
          </text>
        </svg>
        <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div>
            <dt className="kicker">Target quantity</dt>
            <dd className="mt-0.5 font-mono text-lg font-semibold">{data.totalTarget.toLocaleString("en-IN")}</dd>
          </div>
          <div>
            <dt className="kicker">Completed</dt>
            <dd className="mt-0.5 font-mono text-lg font-semibold text-ok">{data.totalCompleted.toLocaleString("en-IN")}</dd>
          </div>
          <div>
            <dt className="kicker">Remaining</dt>
            <dd className="mt-0.5 font-mono text-lg font-semibold text-warn">{remaining.toLocaleString("en-IN")}</dd>
          </div>
          <div>
            <dt className="kicker">Shift-level tracking</dt>
            <dd className="mt-0.5 text-xs italic leading-snug text-muted">
              not recorded yet — shown unavailable rather than estimated
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

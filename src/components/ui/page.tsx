import Link from "next/link";
import { cn } from "@/lib/utils";

export function PageHeader({
  kicker,
  title,
  description,
  actions,
  className,
}: {
  kicker?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-6 flex flex-wrap items-start justify-between gap-3", className)}>
      <div>
        {kicker ? <p className="kicker mb-1">{kicker}</p> : null}
        <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface-sunken px-6 py-10 text-center",
        className,
      )}
    >
      <p className="text-sm font-medium">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-xs text-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

const STAT_TONES = {
  neutral: { text: "text-foreground", rule: "bg-line-strong" },
  ok: { text: "text-ok", rule: "bg-ok" },
  warn: { text: "text-warn", rule: "bg-warn" },
  danger: { text: "text-danger", rule: "bg-danger" },
  info: { text: "text-accent", rule: "bg-accent" },
} as const;

export function StatCard({
  label,
  value,
  hint,
  tone = "neutral",
  href,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: keyof typeof STAT_TONES;
  href?: string;
}) {
  const t = STAT_TONES[tone];
  const inner = (
    <div className="relative h-full overflow-hidden rounded-lg border border-line bg-surface px-4 py-3.5 shadow-[0_1px_2px_rgba(28,25,23,0.05)]">
      <span className={cn("absolute inset-x-0 top-0 h-0.5", t.rule)} />
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className={cn("mt-1.5 font-mono text-[26px] font-semibold leading-none tracking-tight", t.text)}>
        {value}
      </p>
      {hint ? <p className="mt-1.5 text-[11px] leading-snug text-faint">{hint}</p> : null}
    </div>
  );
  if (href) {
    return (
      <Link href={href} className="block rounded-lg transition-shadow hover:shadow-[0_2px_8px_rgba(28,25,23,0.08)]">
        {inner}
      </Link>
    );
  }
  return inner;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-unknown-soft", className)} />;
}

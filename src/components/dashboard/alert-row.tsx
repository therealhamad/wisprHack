import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AlertEntry {
  severity: "high" | "medium";
  text: string;
  href: string;
}

/** Operational alert row: severity bar, label, navigable. */
export function AlertRow({ alert }: { alert: AlertEntry }) {
  return (
    <Link
      href={alert.href}
      className="group relative flex items-center gap-3 overflow-hidden rounded-md border border-line bg-surface-sunken px-3.5 py-2.5 transition-colors hover:border-line-strong"
    >
      <span
        className={cn(
          "absolute inset-y-0 left-0 w-1",
          alert.severity === "high" ? "bg-danger" : "bg-warn",
        )}
      />
      <span
        className={cn(
          "shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider",
          alert.severity === "high"
            ? "border-danger/30 bg-danger-soft text-danger"
            : "border-warn/30 bg-warn-soft text-warn",
        )}
      >
        {alert.severity === "high" ? "critical" : "warning"}
      </span>
      <span className="min-w-0 flex-1 truncate text-[13px]">{alert.text}</span>
      <ArrowRight
        size={13}
        className="shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
      />
    </Link>
  );
}

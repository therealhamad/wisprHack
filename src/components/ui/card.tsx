import { cn } from "@/lib/utils";

/**
 * Panel: the standard surface. Tight radii, hairline border, quiet shadow.
 * `accent` draws a 2px top rule in the given state colour — used sparingly
 * for sections whose content is operationally urgent.
 */
export function Card({
  className,
  accent,
  ...props
}: React.ComponentProps<"div"> & { accent?: "warn" | "danger" | "ok" | "accent" }) {
  const accentClass = {
    warn: "border-t-warn",
    danger: "border-t-danger",
    ok: "border-t-ok",
    accent: "border-t-accent",
  } as const;
  return (
    <div
      className={cn(
        "rounded-lg border border-line bg-surface shadow-[0_1px_2px_rgba(28,25,23,0.05)]",
        accent ? cn("border-t-2", accentClass[accent]) : undefined,
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("flex items-start justify-between gap-4 px-5 pt-4 pb-0", className)}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: React.ComponentProps<"h3">) {
  return <h3 className={cn("text-sm font-semibold tracking-tight", className)} {...props} />;
}

/** Small uppercase kicker rendered above a CardTitle. */
export function CardKicker({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("kicker mb-1", className)} {...props} />;
}

export function CardDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("mt-0.5 text-xs text-muted", className)} {...props} />;
}

export function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("px-5 py-4", className)} {...props} />;
}

export function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("border-t border-line px-5 py-3 text-xs text-muted", className)}
      {...props}
    />
  );
}

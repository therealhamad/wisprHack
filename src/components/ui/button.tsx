import { cn } from "@/lib/utils";

const variants = {
  primary: "bg-accent text-white hover:bg-accent/90 border-transparent",
  secondary: "bg-surface text-foreground border-line hover:bg-unknown-soft",
  ghost: "bg-transparent text-muted border-transparent hover:bg-unknown-soft hover:text-foreground",
  danger: "bg-danger text-white hover:bg-danger/90 border-transparent",
} as const;

const sizes = {
  sm: "h-8 px-3 text-xs",
  md: "h-9 px-4 text-sm",
  lg: "h-10 px-5 text-sm",
} as const;

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: React.ComponentProps<"button"> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
}) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-lg border font-medium transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        "disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
}

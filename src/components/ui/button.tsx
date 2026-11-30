import { cn } from "@/lib/utils";

const variants = {
  primary: "bg-accent text-white border-accent hover:bg-accent-strong active:bg-accent-strong",
  secondary: "bg-surface text-foreground border-line-strong hover:bg-unknown-soft",
  ghost: "bg-transparent text-muted border-transparent hover:bg-unknown-soft hover:text-foreground",
  danger: "bg-danger text-white border-danger hover:bg-danger/90",
  navy: "bg-navy text-white border-navy hover:bg-navy-raised",
} as const;

const sizes = {
  sm: "h-7 px-2.5 text-xs rounded-md",
  md: "h-8.5 px-3.5 text-[13px] rounded-md",
  lg: "h-10 px-5 text-sm rounded-md",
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
        "inline-flex items-center justify-center gap-1.5 border font-medium transition-colors duration-150",
        "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent",
        "disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
}

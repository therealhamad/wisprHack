"use client";

/** shadcn-style Tooltip on Radix, styled with the app's tokens. */
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { cn } from "@/lib/utils";

export function TooltipProvider({ children }: { children: React.ReactNode }) {
  return <TooltipPrimitive.Provider delayDuration={200}>{children}</TooltipPrimitive.Provider>;
}

export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export function TooltipContent({
  className,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        sideOffset={6}
        className={cn(
          "z-50 max-w-64 rounded-md border border-navy-line bg-navy px-2.5 py-1.5 text-[11px] leading-snug text-navy-text shadow-[0_4px_16px_rgba(17,29,51,0.35)]",
          className,
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  );
}

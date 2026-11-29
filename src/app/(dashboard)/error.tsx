"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[ui] dashboard error:", error.message);
  }, [error]);

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-danger/25 bg-danger-soft px-6 py-16 text-center">
      <p className="text-sm font-medium text-danger">Something went wrong loading this page.</p>
      <p className="mt-1 max-w-md text-xs text-muted">
        The operation could not complete. This is not a data-loss situation — try again.
      </p>
      <Button className="mt-4" variant="secondary" onClick={reset}>
        Retry
      </Button>
    </div>
  );
}

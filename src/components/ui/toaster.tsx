"use client";

import { Toaster as SonnerToaster } from "sonner";

/** App-styled toast host (sonner). Mounted once in the dashboard layout. */
export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-right"
      toastOptions={{
        style: {
          background: "#111d33",
          color: "#c7d2e4",
          border: "1px solid #2a3a58",
          borderRadius: "8px",
          fontSize: "13px",
        },
      }}
    />
  );
}

"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function HandoverSummary({ summary }: { summary: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      toast.success("Handover summary copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div>
      <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-md border border-line-strong bg-surface-sunken px-4 py-3 font-mono text-xs leading-relaxed">
        {summary}
      </pre>
      <div className="mt-3">
        <Button size="sm" variant="secondary" onClick={copy}>
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "Copied" : "Copy summary"}
        </Button>
      </div>
    </div>
  );
}

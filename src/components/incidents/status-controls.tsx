"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  INCIDENT_STATUS_TRANSITIONS,
  type IncidentStatus,
} from "@/config/domain";
import { changeIncidentStatusAction } from "@/app/actions/incidents";

interface Props {
  incidentId: string;
  currentStatus: IncidentStatus;
}

export function IncidentStatusControls({ incidentId, currentStatus }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [notes, setNotes] = useState("");

  const allowed = INCIDENT_STATUS_TRANSITIONS[currentStatus] ?? [];

  function change(newStatus: IncidentStatus, resolutionNotes?: string) {
    setError(null);
    startTransition(async () => {
      const res = await changeIncidentStatusAction({
        incidentId,
        newStatus,
        actor: "Priya Nair",
        resolutionNotes,
      });
      if (!res.ok) {
        setError(res.error ?? "Status change failed.");
        toast.error(`Status change failed: ${res.error ?? "unknown error"}`);
        return;
      }
      setResolving(false);
      setNotes("");
      toast.success(`Incident moved to ${newStatus.replace(/_/g, " ").toLowerCase()}`);
      router.refresh();
    });
  }

  if (allowed.length === 0) {
    return <p className="text-xs italic text-muted">This incident is resolved — no further transitions.</p>;
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {allowed.map((s) =>
          s === "RESOLVED" ? (
            <Button key={s} size="sm" variant="secondary" onClick={() => setResolving((v) => !v)} disabled={pending}>
              Mark resolved
            </Button>
          ) : (
            <Button key={s} size="sm" variant="secondary" onClick={() => change(s)} disabled={pending}>
              {pending ? <Loader2 size={13} className="animate-spin" /> : null}
              Move to {s.replace(/_/g, " ").toLowerCase()}
            </Button>
          ),
        )}
      </div>
      {resolving ? (
        <div className="space-y-2 rounded-lg border border-line bg-surface p-3">
          <label className="block text-xs font-semibold uppercase tracking-wide text-muted">
            Resolution notes (required)
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="What was done to resolve this incident?"
            className="w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-[13px] focus:border-accent focus:outline-none"
          />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => change("RESOLVED", notes)} disabled={pending || !notes.trim()}>
              {pending ? <Loader2 size={13} className="animate-spin" /> : null} Confirm resolution
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setResolving(false)} disabled={pending}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
      {error ? <p className="text-xs text-danger">{error}</p> : null}
    </div>
  );
}

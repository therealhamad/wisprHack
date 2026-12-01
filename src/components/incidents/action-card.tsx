"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Pencil, ThumbsDown, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { RecommendedActionView } from "@/types/domain";
import { cn } from "@/lib/utils";
import { completeActionAction, decideActionAction } from "@/app/actions/incidents";

interface Props {
  action: RecommendedActionView;
  employees: { id: string; name: string; role: string }[];
}

export function ActionCard({ action, employees }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"approve" | "reject" | null>(null);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(action.title);
  const [description, setDescription] = useState(action.description);
  const [assigneeId, setAssigneeId] = useState(action.assignee?.id ?? "");

  function decide(decision: "APPROVED" | "REJECTED", edited?: { title: string; description: string; assigneeId: string | null }) {
    setError(null);
    startTransition(async () => {
      const res = await decideActionAction({
        actionId: action.id,
        decision,
        actor: "Priya Nair", // production manager approves in this prototype
        edited: decision === "APPROVED" && edited ? edited : undefined,
      });
      if (!res.ok) {
        setError(res.error ?? "Decision failed.");
        toast.error(`Decision failed: ${res.error ?? "unknown error"}`);
        return;
      }
      setConfirming(null);
      setEditing(false);
      if (decision === "APPROVED") {
        toast.success(`Action approved — ${res.effectSummary ?? "state change applied"}`);
      } else {
        toast.info("Action rejected — no operational data was changed");
      }
      router.refresh();
    });
  }

  function complete() {
    setError(null);
    startTransition(async () => {
      const res = await completeActionAction(action.id, "Priya Nair");
      if (!res.ok) {
        setError(res.error ?? "Could not complete action.");
        toast.error(`Could not complete action: ${res.error ?? "unknown error"}`);
        return;
      }
      toast.success(`Completed: ${action.title}`);
      router.refresh();
    });
  }

  const isPending = action.approvalStatus === "PENDING";
  const isApproved = action.approvalStatus === "APPROVED";
  const isCompleted = action.executionStatus === "COMPLETED";

  return (
    <div className={cn("rounded-lg border p-4", isPending ? "border-warn/30 bg-warn-soft/40" : "border-line bg-surface")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">{action.title}</p>
          <p className="mt-1 max-w-xl text-xs text-muted">{action.description}</p>
          <p className="mt-1.5 text-[11px] text-faint">Why: {action.reason}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <StatusBadge status={action.approvalStatus} />
          <Badge tone="neutral">{action.priority.toLowerCase()} priority</Badge>
          {action.department ? <Badge tone="info">{action.department.toLowerCase()}</Badge> : null}
        </div>
      </div>

      {action.assignee ? (
        <p className="mt-2 text-[11px] text-muted">
          Assigned to: <span className="font-medium text-foreground">{action.assignee.name}</span> ({action.assignee.role})
        </p>
      ) : null}

      {isApproved && action.effectSummary ? (
        <p className="mt-2 rounded-md bg-ok-soft px-2.5 py-1.5 text-[11px] text-ok">Applied: {action.effectSummary}</p>
      ) : null}
      {isCompleted ? (
        <p className="mt-1 text-[11px] text-ok">Completed.</p>
      ) : null}

      {error ? <p className="mt-2 text-xs text-danger">{error}</p> : null}

      {isPending ? (
        <div className="mt-3">
          {editing ? (
            <div className="space-y-2 rounded-lg border border-line bg-surface p-3">
              <input value={title} onChange={(e) => setTitle(e.target.value)} className={fieldClass} />
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={fieldClass} />
              <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className={fieldClass}>
                <option value="">Unassigned</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.name} — {e.role}</option>
                ))}
              </select>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => decide("APPROVED", { title, description, assigneeId: assigneeId || null })} disabled={pending}>
                  {pending ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Save & approve
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setEditing(false)} disabled={pending}>
                  <X size={13} /> Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <AlertDialog open={confirming === "approve"} onOpenChange={(o) => !o && setConfirming(null)}>
                <Button size="sm" onClick={() => setConfirming("approve")} disabled={pending}>
                  <Check size={13} /> Approve
                </Button>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Approve “{action.title}”?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Approving applies this action&apos;s state change to factory records immediately and
                      records the decision in the incident history.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => decide("APPROVED")} disabled={pending}>
                      {pending ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                      Confirm approval
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>

              <Button size="sm" variant="secondary" onClick={() => setEditing(true)} disabled={pending}>
                <Pencil size={13} /> Edit & approve
              </Button>

              <AlertDialog open={confirming === "reject"} onOpenChange={(o) => !o && setConfirming(null)}>
                <Button size="sm" variant="ghost" onClick={() => setConfirming("reject")} disabled={pending}>
                  <ThumbsDown size={13} /> Reject
                </Button>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Reject “{action.title}”?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Rejecting records the decision without changing any operational data. The
                      recommendation stays visible in the incident history as rejected.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      className="border-danger bg-danger hover:bg-danger/90"
                      onClick={() => decide("REJECTED")}
                      disabled={pending}
                    >
                      {pending ? <Loader2 size={13} className="animate-spin" /> : <ThumbsDown size={13} />}
                      Confirm rejection
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          )}
        </div>
      ) : null}

      {isApproved && !isCompleted ? (
        <div className="mt-3">
          <Button size="sm" variant="secondary" onClick={complete} disabled={pending}>
            {pending ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Mark completed
          </Button>
        </div>
      ) : null}
    </div>
  );
}

const fieldClass = "w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-[13px] focus:border-accent focus:outline-none";

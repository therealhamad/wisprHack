"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, Check, Loader2, Mic, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardKicker, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EvidenceBadge } from "@/components/ui/evidence";
import { StatusBadge } from "@/components/ui/status-badge";
import { CATEGORY_LABELS, INCIDENT_CATEGORIES, PRIORITIES, type IncidentCategory, type Priority } from "@/config/domain";
import type { IncidentDraft } from "@/types/domain";
import { cn } from "@/lib/utils";
import { createIncidentAction, extractIncidentDraftAction } from "@/app/actions/incidents";


interface EmployeeOption {
  id: string;
  name: string;
  role: string;
}

export function ReportFlow({ employees }: { employees: EmployeeOption[] }) {
  const router = useRouter();
  const [step, setStep] = useState<"input" | "review">("input");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [degraded, setDegraded] = useState(false);
  const [draft, setDraft] = useState<IncidentDraft | null>(null);
  const [pending, startTransition] = useTransition();

  // editable review state
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<IncidentCategory>("GENERAL");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [cause, setCause] = useState("");
  const [machineId, setMachineId] = useState<string>("");
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [reportedById, setReportedById] = useState<string>(employees[0]?.id ?? "");

  function submitDictation() {
    setError(null);
    startTransition(async () => {
      const res = await extractIncidentDraftAction(text);
      if (!res.ok || !res.draft) {
        setError(res.error ?? "Extraction failed.");
        return;
      }
      const d = res.draft;
      setDraft(d);
      setDegraded(Boolean(res.degraded));
      setTitle(d.extraction.title);
      setCategory(d.extraction.category);
      setDescription(d.extraction.description);
      setPriority(d.extraction.urgency.level);
      setCause(d.extraction.cause ?? "");
      setMachineId(d.suggestedMachineId ?? "");
      setSelectedOrderIds(d.suggestedOrderIds);
      setStep("review");
    });
  }

  function toggleOrder(id: string) {
    setSelectedOrderIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function saveIncident() {
    if (!draft) return;
    setError(null);
    startTransition(async () => {
      const res = await createIncidentAction({
        originalUpdate: text,
        extraction: {
          ...draft.extraction,
          title,
          category,
          description,
          cause: cause.trim() || null,
          urgency: { ...draft.extraction.urgency, level: priority },
        },
        machineId: machineId || null,
        orderLinks: selectedOrderIds.map((orderId) => ({
          orderId,
          note: draft.orderResolutions.find((r) =>
            r.resolution.candidates.some((c) => c.entity.id === orderId),
          )?.resolution.candidates.find((c) => c.entity.id === orderId)?.matchReason ?? null,
        })),
        reportedById: reportedById || null,
      });
      if (!res.ok || !res.incidentId) {
        setError(res.error ?? "Saving failed.");
        return;
      }
      router.push(`/incidents/${res.incidentId}`);
    });
  }

  if (step === "input") {
    const chars = text.trim().length;
    const minChars = 15;
    const ready = chars >= minChars;
    return (
      <div>
          <Card accent="accent">
            <div className="border-b border-line bg-navy px-5 py-3.5 text-white rounded-t-lg">
              <p className="kicker text-navy-muted">Voice-first incident reporting</p>
              <p className="mt-0.5 flex items-center gap-2 text-sm font-semibold">
                <Mic size={15} className="text-accent-soft" />
                Dictate your operational update
              </p>
            </div>
            <CardContent className="pt-4">
              <ol className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
                <li className="flex items-center gap-1.5">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-accent-soft font-mono text-[10px] font-semibold text-accent">1</span>
                  Start <span className="font-medium text-foreground">Wispr Flow</span> anywhere on this page
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-accent-soft font-mono text-[10px] font-semibold text-accent">2</span>
                  Speak naturally — machines, delays, shortages, quality
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-accent-soft font-mono text-[10px] font-semibold text-accent">3</span>
                  Submit the dictated text for analysis
                </li>
              </ol>

              <div className="relative">
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={9}
                  placeholder="e.g. Machine 3 has stopped because the bearing overheated. The 500-unit order for Friday is affected. We have another machine available, but maintenance needs to inspect it before we move production."
                  className="w-full resize-y rounded-md border border-line-strong bg-surface-sunken px-4 py-3.5 text-[15px] leading-relaxed shadow-inner placeholder:text-faint focus:border-accent focus:bg-surface focus:outline-none"
                />
                {pending ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-md bg-surface/90 text-center">
                    <Loader2 size={20} className="animate-spin text-accent" />
                    <p className="text-xs font-medium">Analysing update — extracting incident details…</p>
                    <p className="text-[11px] text-faint">Matching machines, orders and materials against factory records</p>
                  </div>
                ) : null}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className={cn("font-mono text-[11px]", ready ? "text-ok" : "text-faint")}>
                  {chars} characters{!ready ? ` · minimum ${minChars}` : " · ready"}
                </p>
                <Button size="lg" onClick={submitDictation} disabled={pending || !ready}>
                  {pending ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                  {pending ? "Analysing…" : "Analyse update"}
                </Button>
              </div>
              {error ? (
                <p className="mt-3 flex items-center gap-1.5 rounded-md border border-danger/25 bg-danger-soft px-3 py-2 text-xs text-danger">
                  <AlertTriangle size={13} className="shrink-0" /> {error}
                </p>
              ) : null}
            </CardContent>
          </Card>
    </div>
  );
  }

  // ---- review step ----
  const machineCandidates = draft?.machineResolution?.candidates ?? [];

  return (
    <div className="space-y-4">
      {degraded ? (
        <div className="flex items-start gap-2 rounded-lg border border-warn/25 bg-warn-soft px-4 py-3 text-xs text-warn">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span>
            The AI provider could not be reached, so a deterministic rule-based extraction was used.
            Review the fields below carefully.
          </span>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Extracted incident — review & correct</CardTitle>
                <CardDescription>
                  Everything below was extracted from your dictation. Edit before saving; the original
                  dictated text is stored verbatim on the incident.
                </CardDescription>
              </div>
              <EvidenceBadge kind={draft?.extraction.source === "llm" ? "recommended" : "derived"} />
            </CardHeader>
            <CardContent className="space-y-4">
              <Field label="Title">
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={inputClass}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Category">
                  <select value={category} onChange={(e) => setCategory(e.target.value as IncidentCategory)} className={inputClass}>
                    {INCIDENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Priority">
                  <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} className={inputClass}>
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p.toLowerCase()}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="Description">
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className={inputClass} />
              </Field>
              <Field label="Reported cause" hint={draft?.extraction.cause === null ? "Not stated in the update — leave empty if unknown." : undefined}>
                <input value={cause} onChange={(e) => setCause(e.target.value)} className={inputClass} placeholder="e.g. bearing overheated" />
              </Field>
              <Field label="Reported by">
                <select value={reportedById} onChange={(e) => setReportedById(e.target.value)} className={inputClass}>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>{e.name} — {e.role}</option>
                  ))}
                </select>
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Matched factory records</CardTitle>
                <CardDescription>
                  Confirm which records this incident concerns. Ambiguous matches need your decision —
                  nothing is linked automatically without confirmation.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Machine</p>
                {machineCandidates.length === 0 ? (
                  <p className="text-xs italic text-muted">
                    No machine could be matched from the update — it will be recorded as unknown.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    <label className={radioRow(machineId === "")}>
                      <input type="radio" name="machine" checked={machineId === ""} onChange={() => setMachineId("")} />
                      <span className="italic text-muted">No machine / leave unknown</span>
                    </label>
                    {machineCandidates.map((c) => (
                      <label key={c.entity.id} className={radioRow(machineId === c.entity.id)}>
                        <input type="radio" name="machine" checked={machineId === c.entity.id} onChange={() => setMachineId(c.entity.id)} />
                        <span className="font-medium">{c.entity.code}</span>
                        <span>{c.entity.name}</span>
                        <StatusBadge status={c.entity.status} />
                        <Badge tone="neutral">{c.entity.category}</Badge>
                        <span className="ml-auto text-[11px] text-faint">{c.matchReason}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Affected production orders</p>
                {draft && draft.orderResolutions.length > 0 ? (
                  <div className="space-y-3">
                    {draft.orderResolutions.map((r, idx) => (
                      <div key={idx} className="rounded-lg border border-line p-3">
                        <p className="mb-2 text-xs">
                          Reference in update: <span className="font-medium">“{r.ref}”</span>
                          {r.resolution.outcome === "ambiguous" ? (
                            <Badge tone="warn" className="ml-2">ambiguous — pick one or more</Badge>
                          ) : null}
                        </p>
                        <div className="space-y-1.5">
                          {r.resolution.candidates.map((c) => (
                            <label key={c.entity.id} className={radioRow(selectedOrderIds.includes(c.entity.id))}>
                              <input
                                type="checkbox"
                                checked={selectedOrderIds.includes(c.entity.id)}
                                onChange={() => toggleOrder(c.entity.id)}
                              />
                              <span className="font-medium">{c.entity.orderNumber}</span>
                              <span>{c.entity.productName}</span>
                              <span className="text-faint">{c.entity.targetQuantity} units</span>
                              <span className="ml-auto text-[11px] text-faint">{c.matchReason}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs italic text-muted">No production order references detected in the update.</p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Open questions from the update</CardTitle>
                <CardDescription>Reported by the extraction — resolve or carry them onto the incident.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(draft?.extraction.missingInfo.length ?? 0) === 0 ? null : (
                <ul className="list-disc space-y-1 pl-4 text-muted">
                  {draft!.extraction.missingInfo.map((m, i) => <li key={i}>{m}</li>)}
                </ul>
              )}
              {(draft?.extraction.ambiguities.length ?? 0) === 0 ? null : (
                <ul className="list-disc space-y-1 pl-4 text-warn">
                  {draft!.extraction.ambiguities.map((m, i) => <li key={i}>{m}</li>)}
                </ul>
              )}
              {(draft?.extraction.missingInfo.length ?? 0) === 0 && (draft?.extraction.ambiguities.length ?? 0) === 0 ? (
                <p className="italic text-muted">Nothing flagged — the update was clear.</p>
              ) : null}
              {draft?.extraction.affectedQty != null ? (
                <p className="text-muted">Affected quantity stated in update: <span className="font-medium text-foreground">{draft.extraction.affectedQty} units</span></p>
              ) : null}
              {draft?.extraction.deadlineHint ? (
                <p className="text-muted">Deadline hint: <span className="font-medium text-foreground">{draft.extraction.deadlineHint}</span></p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 pt-4">
              {error ? (
                <p className="flex items-center gap-1.5 text-xs text-danger">
                  <AlertTriangle size={13} /> {error}
                </p>
              ) : null}
              <Button className="w-full" onClick={saveIncident} disabled={pending || !title.trim() || selectedOrderIds.length === 0 && category !== "GENERAL"}>
                {pending ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                Save incident & generate actions
              </Button>
              <Button variant="secondary" className="w-full" onClick={() => setStep("input")} disabled={pending}>
                <ArrowLeft size={15} /> Back to dictation
              </Button>
              <p className="text-[11px] leading-relaxed text-faint">
                Saving creates the incident, links the confirmed records and generates recommended
                actions — all of which still require explicit approval before anything changes.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

    </div>
  );
}

const inputClass =
  "w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-[13px] focus:border-accent focus:outline-none";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="kicker mb-1.5 block">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-faint">{hint}</span> : null}
    </label>
  );
}

function radioRow(active: boolean): string {
  return cn(
    "flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-[13px] transition-colors",
    active ? "border-accent bg-accent-soft" : "border-line hover:bg-unknown-soft",
  );
}

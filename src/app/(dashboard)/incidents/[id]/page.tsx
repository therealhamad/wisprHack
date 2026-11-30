import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Cog, PackageSearch, TriangleAlert, CircleCheck, CircleHelp } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/ui/page";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge, PriorityBadge } from "@/components/ui/status-badge";
import { EvidenceBadge, EvidenceValue } from "@/components/ui/evidence";
import { ActionCard } from "@/components/incidents/action-card";
import { IncidentStatusControls } from "@/components/incidents/status-controls";
import { getIncidentRow, computeImpactForIncident, listEmployees } from "@/services/incident-service";
import { CATEGORY_LABELS, type IncidentCategory, type IncidentStatus, type Priority } from "@/config/domain";
import type { RecommendedActionView } from "@/types/domain";
import { formatDateTime, formatDate, titleCase } from "@/lib/utils";


export default async function IncidentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const incident = await getIncidentRow(id);
  if (!incident) notFound();

  const [impact, employees] = await Promise.all([
    computeImpactForIncident(incident.id),
    listEmployees(),
  ]);

  const employeeOptions = employees.map((e) => ({ id: e.id, name: e.name, role: e.role }));
  const actions: RecommendedActionView[] = incident.actions.map((a) => {
    const approvalEntry = incident.activity.find(
      (l) => l.action.startsWith(`Approved action: ${a.title} — `),
    );
    return {
      id: a.id,
      incidentId: a.incidentId,
      title: a.title,
      description: a.description,
      reason: a.reason,
      department: (a.department ?? null) as RecommendedActionView["department"],
      priority: a.priority as Priority,
      approvalStatus: a.approvalStatus,
      executionStatus: a.executionStatus,
      effectType: null,
      assignee: a.assignee ? { id: a.assignee.id, name: a.assignee.name, role: a.assignee.role } : null,
      createdAt: a.createdAt.toISOString(),
      approvedAt: a.approvedAt?.toISOString() ?? null,
      completedAt: a.completedAt?.toISOString() ?? null,
      effectSummary: approvalEntry
        ? approvalEntry.action.replace(`Approved action: ${a.title} — `, "")
        : null,
    };
  });

  const pendingCount = actions.filter((a) => a.approvalStatus === "PENDING").length;

  return (
    <div>
      <Link href="/incidents" className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-foreground">
        <ArrowLeft size={13} /> All incidents
      </Link>

      <PageHeader
        title={`${incident.code} — ${incident.title}`}
        description={CATEGORY_LABELS[incident.category as IncidentCategory] ?? incident.category}
        actions={
          <div className="flex items-center gap-2">
            <PriorityBadge priority={incident.priority} />
            <StatusBadge status={incident.status} />
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* Original dictation + extracted info */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Reported update</CardTitle>
                <CardDescription>
                  Dictated by {incident.reportedBy?.name ?? "unknown"} · {formatDateTime(incident.createdAt)}
                </CardDescription>
              </div>
              <EvidenceBadge kind="reported" />
            </CardHeader>
            <CardContent>
              <blockquote className="rounded-lg border-l-2 border-accent bg-accent-soft/50 px-4 py-3 text-sm italic leading-relaxed">
                “{incident.originalUpdate}”
              </blockquote>
              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-3">
                <Detail label="Reported cause">
                  <EvidenceValue kind={incident.reportedCause ? "reported" : "unknown"}>
                    {incident.reportedCause ?? "not stated"}
                  </EvidenceValue>
                </Detail>
                <Detail label="Affected quantity">
                  <EvidenceValue kind={incident.affectedQty != null ? "reported" : "unknown"}>
                    {incident.affectedQty != null ? `${incident.affectedQty} units` : "not stated"}
                  </EvidenceValue>
                </Detail>
                <Detail label="Deadline hint">
                  <EvidenceValue kind={incident.urgencyReason ? "reported" : "unknown"}>
                    {extractedField(incident.extractedJson, "deadlineHint") ?? "not stated"}
                  </EvidenceValue>
                </Detail>
                <Detail label="Department">
                  {extractedField(incident.extractedJson, "department")?.toLowerCase() ?? "—"}
                </Detail>
                <Detail label="Extraction source">
                  {extractedField(incident.extractedJson, "source") === "llm" ? "AI model" : "Rule-based extractor"}
                </Detail>
                <Detail label="Urgency reason">{incident.urgencyReason ?? "—"}</Detail>
              </dl>
            </CardContent>
          </Card>

          {/* Impact analysis */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Impact analysis</CardTitle>
                <CardDescription>
                  Recomputed live from factory records — facts, risks and unknowns are labelled separately.
                </CardDescription>
              </div>
              <EvidenceBadge kind="derived" />
            </CardHeader>
            <CardContent className="space-y-5">
              {/* Machine */}
              <section>
                <SectionTitle icon={<Cog size={13} />}>Machine</SectionTitle>
                {impact.machine ? (
                  <div className="space-y-1.5 text-sm">
                    <p>
                      <span className="font-medium">{impact.machine.code}</span> — {impact.machine.name}{" "}
                      <StatusBadge status={impact.machine.status} />
                    </p>
                    <p className="text-xs text-muted">
                      Category: {impact.machine.category} · Last maintenance: {formatDate(impact.machine.lastMaintenanceAt)} · Next due: {formatDate(impact.machine.nextMaintenanceDue)}
                    </p>
                    {impact.machineNote ? (
                      <p className="text-xs text-muted">
                        <EvidenceValue kind="reported">{impact.machineNote}</EvidenceValue>
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-sm italic text-muted">No machine linked to this incident.</p>
                )}
              </section>

              {/* Affected orders */}
              <section>
                <SectionTitle icon={<PackageSearch size={13} />}>
                  Affected production orders ({impact.affectedOrders.length})
                </SectionTitle>
                {impact.affectedOrders.length === 0 ? (
                  <p className="text-sm italic text-muted">No active orders linked.</p>
                ) : (
                  <div className="space-y-2">
                    {impact.affectedOrders.map((o) => (
                      <div key={o.orderId} className="rounded-lg border border-line p-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-medium">
                            {o.orderNumber} — {o.productName}
                            {o.customerName ? <span className="text-muted"> · {o.customerName}</span> : null}
                          </p>
                          <StatusBadge status={o.status} />
                        </div>
                        <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted sm:grid-cols-4">
                          <span>Target: {o.targetQuantity}</span>
                          <span>Completed: {o.completedQuantity}</span>
                          <span>Remaining: <span className="font-medium text-foreground">{o.remainingQuantity}</span></span>
                          <span>
                            Deadline: {formatDate(o.deadline)}{" "}
                            <span className={o.deadlineRisk === "at_risk" ? "font-medium text-danger" : ""}>
                              ({o.daysUntilDeadline != null ? (o.daysUntilDeadline < 0 ? "overdue" : `${o.daysUntilDeadline}d`) : "unknown"})
                            </span>
                          </span>
                        </div>
                        {o.assignedMachine ? (
                          <p className="mt-1 text-xs text-muted">
                            Machine: {o.assignedMachine.code} <StatusBadge status={o.assignedMachine.status} />
                          </p>
                        ) : (
                          <p className="mt-1 text-xs text-muted">Machine: unassigned</p>
                        )}
                        {o.linkNote ? <p className="mt-1 text-[11px] text-faint">Linked because: {o.linkNote}</p> : null}
                        {o.materialShortfalls.map((s) => (
                          <p key={s.materialId} className="mt-1 text-xs text-warn">
                            Material gap: {s.materialName} — needs {s.requiredForRemaining} {s.unit}, {s.available} {s.unit} in stock
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Alternative machines */}
              {impact.category === "MACHINE_BREAKDOWN" ? (
                <section>
                  <SectionTitle icon={<Cog size={13} />}>Alternative machines</SectionTitle>
                  {impact.alternativeMachines.length === 0 ? (
                    <p className="text-sm italic text-muted">
                      No other machine of this category exists in the factory.
                    </p>
                  ) : (
                    <div className="space-y-1.5 text-sm">
                      {impact.alternativeMachines.map((a) => (
                        <div key={a.machine.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-line px-3 py-2">
                          <span className="font-medium">{a.machine.code}</span>
                          <span>{a.machine.name}</span>
                          <StatusBadge status={a.machine.status} />
                          <Badge tone={a.usable ? "ok" : "danger"}>{a.usabilityNote}</Badge>
                          <span className="text-[11px] text-faint">{a.loadNote}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ) : null}

              {/* Materials */}
              {impact.materials.length > 0 ? (
                <section>
                  <SectionTitle icon={<PackageSearch size={13} />}>Material position</SectionTitle>
                  <div className="space-y-1.5 text-sm">
                    {impact.materials.map((m) => (
                      <div key={m.materialId} className="flex flex-wrap items-center gap-2 rounded-lg border border-line px-3 py-2">
                        <span className="font-medium">{m.code}</span>
                        <span>{m.name}</span>
                        <span className="text-xs text-muted">
                          {m.available} {m.unit} in stock · reorder at {m.reorderLevel} {m.unit}
                        </span>
                        {m.belowReorder ? <Badge tone="danger">below reorder level</Badge> : <Badge tone="ok">stock ok</Badge>}
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Risks */}
              <section>
                <SectionTitle icon={<TriangleAlert size={13} />}>Potential risks</SectionTitle>
                {impact.risks.length === 0 ? (
                  <p className="text-sm italic text-muted">No risks computed from current data.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {impact.risks.map((r, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <Badge tone={r.severity === "high" ? "danger" : r.severity === "medium" ? "warn" : "neutral"}>
                          {r.severity}
                        </Badge>
                        <div>
                          <p>{r.statement}</p>
                          <p className="text-[11px] text-faint">Basis: {r.basis}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-[11px] text-faint">
                  Risks are potential outcomes derived from records — not confirmed delays.
                </p>
              </section>

              {/* Unknowns */}
              {impact.unknowns.length > 0 ? (
                <section>
                  <SectionTitle icon={<CircleHelp size={13} />}>Unknown / needs confirmation</SectionTitle>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
                    {impact.unknowns.map((u, i) => <li key={i}>{u}</li>)}
                  </ul>
                </section>
              ) : null}

              {/* Consequences */}
              {impact.consequences.length > 0 ? (
                <section>
                  <SectionTitle icon={<CircleCheck size={13} />}>Likely operational consequences</SectionTitle>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
                    {impact.consequences.map((c, i) => <li key={i}>{c}</li>)}
                  </ul>
                </section>
              ) : null}
            </CardContent>
          </Card>

          {/* Actions */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Recommended actions</CardTitle>
                <CardDescription>
                  {pendingCount > 0
                    ? `${pendingCount} action${pendingCount === 1 ? "" : "s"} awaiting a decision. Approving applies the state change immediately.`
                    : "All recommendations have been decided."}
                </CardDescription>
              </div>
              <EvidenceBadge kind="recommended" />
            </CardHeader>
            <CardContent className="space-y-3">
              {actions.length === 0 ? (
                <EmptyState title="No actions generated" className="border-0 py-6" />
              ) : (
                actions.map((a) => <ActionCard key={a.id} action={a} employees={employeeOptions} />)
              )}
            </CardContent>
          </Card>
        </div>

        {/* Side column */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Incident status</CardTitle>
                <CardDescription>Transitions are validated and logged.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <IncidentStatusControls incidentId={incident.id} currentStatus={incident.status as IncidentStatus} />
              {incident.resolutionNotes ? (
                <div className="mt-3 rounded-lg bg-ok-soft p-3 text-xs text-ok">
                  <p className="font-medium">Resolution notes</p>
                  <p className="mt-1">{incident.resolutionNotes}</p>
                  <p className="mt-1 text-[10px] opacity-75">{formatDateTime(incident.resolvedAt)}</p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Activity history</CardTitle>
                <CardDescription>Complete audit trail for this incident.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <ol className="space-y-3">
                {incident.activity.map((a) => (
                  <li key={a.id} className="border-l border-line pl-3 text-xs">
                    <p className="text-[10px] text-faint">{formatDateTime(a.createdAt)}</p>
                    <p>
                      <span className="font-medium">{a.actor}</span>{" "}
                      <span className="text-muted">{a.action}</span>
                    </p>
                    {a.previousState || a.newState ? (
                      <p className="mt-0.5 text-[10px] text-faint">
                        {a.previousState ? `${titleCase(a.previousState)} → ` : ""}
                        {a.newState ? titleCase(a.newState) : ""}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-faint">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

function SectionTitle({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
      {icon}
      {children}
    </h4>
  );
}

function extractedField(extractedJson: string | null, field: string): string | null {
  if (!extractedJson) return null;
  try {
    const parsed = JSON.parse(extractedJson) as Record<string, unknown>;
    const v = parsed[field];
    return typeof v === "string" ? v : null;
  } catch {
    return null;
  }
}

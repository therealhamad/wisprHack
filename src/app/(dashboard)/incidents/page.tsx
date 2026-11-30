import Link from "next/link";
import { Mic } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { StatusBadge, PriorityBadge } from "@/components/ui/status-badge";
import { Table, Th, Td, Tr } from "@/components/ui/table";
import { listIncidents } from "@/services/incident-service";
import {
  CATEGORY_LABELS,
  INCIDENT_CATEGORIES,
  INCIDENT_STATUSES,
  PRIORITIES,
  type IncidentCategory,
  type IncidentStatus,
  type Priority,
} from "@/config/domain";
import { formatDate, formatRelative } from "@/lib/utils";
import { IncidentFiltersBar } from "@/components/incidents/filters-bar";


interface SearchParams {
  category?: string;
  status?: string;
  priority?: string;
  sort?: string;
}

export default async function IncidentsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const validCategory = INCIDENT_CATEGORIES.includes(sp.category as IncidentCategory)
    ? (sp.category as IncidentCategory)
    : undefined;
  const validStatus = INCIDENT_STATUSES.includes(sp.status as IncidentStatus)
    ? (sp.status as IncidentStatus)
    : undefined;
  const validPriority = PRIORITIES.includes(sp.priority as Priority)
    ? (sp.priority as Priority)
    : undefined;
  const sort = sp.sort === "priority" || sp.sort === "deadline" ? sp.sort : "newest";

  const incidents = await listIncidents({
    category: validCategory,
    status: validStatus,
    priority: validPriority,
    sort,
  });

  return (
    <div>
      <PageHeader
        kicker="Operations record"
        title="Incidents"
        description="Every reported operational update, its extracted context and its approved actions."
        actions={
          <Link
            href="/incidents/new"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent/90"
          >
            <Mic size={15} /> Report incident
          </Link>
        }
      />

      <IncidentFiltersBar
        categories={[...INCIDENT_CATEGORIES]}
        statuses={[...INCIDENT_STATUSES]}
        priorities={[...PRIORITIES]}
      />

      {incidents.length === 0 ? (
        <EmptyState
          title="No incidents match these filters"
          description="Try clearing the filters, or report a new incident by dictating an update."
          action={
            <Link href="/incidents/new" className="text-sm font-medium text-accent hover:underline">
              Report an incident
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-[0_1px_2px_rgba(28,25,23,0.05)]">
          <Table>
            <thead>
              <tr>
                <Th>Incident</Th>
                <Th>Category</Th>
                <Th>Priority</Th>
                <Th>Status</Th>
                <Th>Machine</Th>
                <Th>Orders</Th>
                <Th>Actions</Th>
                <Th>Reported</Th>
              </tr>
            </thead>
            <tbody>
              {incidents.map((i) => (
                <Tr key={i.id}>
                  <Td>
                    <Link href={`/incidents/${i.id}`} className="font-mono text-[13px] font-semibold text-accent hover:underline">
                      {i.code}
                    </Link>
                    <div className="max-w-sm truncate text-xs text-muted">{i.title}</div>
                  </Td>
                  <Td className="text-xs">{CATEGORY_LABELS[i.category as IncidentCategory] ?? i.category}</Td>
                  <Td><PriorityBadge priority={i.priority} /></Td>
                  <Td><StatusBadge status={i.status} /></Td>
                  <Td className="text-xs">{i.machine?.code ?? "—"}</Td>
                  <Td className="text-xs">
                    {i.affectedOrders.length === 0 ? (
                      "—"
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {i.affectedOrders.map((l) => (
                          <Badge key={l.id} tone="neutral">{l.order.orderNumber}</Badge>
                        ))}
                      </div>
                    )}
                  </Td>
                  <Td className="text-xs">
                    {i.actions.filter((a) => a.approvalStatus === "PENDING").length > 0 ? (
                      <Badge tone="warn">
                        {i.actions.filter((a) => a.approvalStatus === "PENDING").length} pending
                      </Badge>
                    ) : (
                      <span className="text-faint">{i.actions.length} total</span>
                    )}
                  </Td>
                  <Td className="text-xs text-muted">
                    {formatRelative(i.createdAt)}
                    <div className="text-[11px] text-faint">{i.reportedBy?.name ?? "Unknown"}</div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}
      <p className="mt-3 text-[11px] text-faint">
        Sorted by {sort === "newest" ? "newest first" : sort === "priority" ? "priority, then newest" : sort}. Deadlines shown as reported; {incidents.length > 0 ? `oldest report ${formatDate(incidents[incidents.length - 1].createdAt)}` : ""}.
      </p>
    </div>
  );
}

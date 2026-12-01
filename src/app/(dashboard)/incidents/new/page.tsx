export const dynamic = "force-dynamic";

import { PageHeader } from "@/components/ui/page";
import { listEmployees } from "@/services/incident-service";
import { ReportFlow } from "@/components/incidents/report-flow";


export default async function NewIncidentPage() {
  const employees = await listEmployees();
  return (
    <div>
      <PageHeader
        title="Report incident"
        description="Dictate your update with Wispr Flow into the box below, exactly as you would tell it to a colleague. The system extracts the essentials, matches them against factory records and prepares an incident for your review."
      />
      <ReportFlow
        employees={employees.map((e) => ({ id: e.id, name: e.name, role: e.role }))}
      />
    </div>
  );
}

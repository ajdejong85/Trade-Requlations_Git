import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/Ui";

export default async function AuditPage() {
  const events = await prisma.auditEvent.findMany({ orderBy: { timestamp: "desc" }, take: 400 });
  return (
    <>
      <PageHeader
        title="Audit trail"
        subtitle="Append-only. Product HTS changes and exception closures always write events. Source files are retained with a 5-year-from-entry default."
      />
      <div className="card">
        <table className="data">
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Actor</th>
              <th>Entity</th>
              <th>Field</th>
              <th>Old</th>
              <th>New</th>
              <th>Reason</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id}>
                <td>{e.timestamp.toISOString()}</td>
                <td>{e.actor}</td>
                <td>
                  {e.entityType} {e.entityId.slice(0, 10)}
                </td>
                <td>{e.field}</td>
                <td>{e.oldValue}</td>
                <td>{e.newValue}</td>
                <td>{e.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

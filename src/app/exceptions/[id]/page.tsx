import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { PageHeader, Tag } from "@/components/Ui";
import { dt } from "@/lib/format";
import { CloseException } from "@/components/CloseException";
import Link from "next/link";

export default async function ExceptionDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const item = await prisma.exception.findUnique({ where: { id } });
  if (!item) notFound();
  const audit = await prisma.auditEvent.findMany({
    where: { entityType: "Exception", entityId: item.id },
    orderBy: { timestamp: "desc" },
  });
  let href: string | null = null;
  if (item.entityType === "Line") {
    const line = await prisma.line.findUnique({ where: { id: item.entityId } });
    if (line) href = `/entries/${line.entryId}`;
  } else if (item.entityType === "Entry") href = `/entries/${item.entityId}`;
  else if (item.entityType === "Document") href = `/ingest/${item.entityId}`;
  else if (item.entityType === "Gap") href = "/policies";
  return (
    <>
      <PageHeader title={item.type} subtitle={item.sourceRule} />
      <div className="grid-2">
        <div className="card">
          <dl className="kv">
            <dt>Status</dt>
            <dd>
              <Tag tone={item.status === "open" ? "warn" : "ok"}>{item.status}</Tag>
            </dd>
            <dt>Severity</dt>
            <dd>{item.severity}</dd>
            <dt>Owner</dt>
            <dd>{item.owner}</dd>
            <dt>Opened</dt>
            <dd>{dt(item.openedAt)}</dd>
            <dt>Due</dt>
            <dd>{dt(item.dueDate)}</dd>
            <dt>Entity</dt>
            <dd>
              {href ? <Link href={href}>{item.entityType}</Link> : item.entityType} {item.entityId}
            </dd>
            <dt>Resolution</dt>
            <dd>{item.resolution ?? "—"}</dd>
          </dl>
        </div>
        {item.status === "open" ? <CloseException id={item.id} /> : <div className="card">Closed / waived.</div>}
      </div>
      <div className="card">
        <h3>Audit history</h3>
        <table className="data">
          <thead>
            <tr>
              <th>When</th>
              <th>Actor</th>
              <th>Field</th>
              <th>Old</th>
              <th>New</th>
              <th>Reason</th>
            </tr>
          </thead>
          <tbody>
            {audit.map((a) => (
              <tr key={a.id}>
                <td>{a.timestamp.toISOString()}</td>
                <td>{a.actor}</td>
                <td>{a.field}</td>
                <td>{a.oldValue}</td>
                <td>{a.newValue}</td>
                <td>{a.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

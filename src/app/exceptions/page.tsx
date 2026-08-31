import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { PageHeader, Tag } from "@/components/Ui";
import { dt } from "@/lib/format";

function matchesSeverity(severity: string, filter?: string) {
  if (!filter) return true;
  if (filter === "attention") return severity === "high" || severity === "critical";
  return severity === filter;
}

export default async function ExceptionsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; status?: string; sla?: string; severity?: string }>;
}) {
  const { type, status, sla, severity } = await searchParams;
  const all = await prisma.exception.findMany({ orderBy: { openedAt: "desc" } });
  const now = new Date();
  const rows = all.filter((x) => {
    if (type && x.type !== type) return false;
    if (status && x.status !== status) return false;
    if (!matchesSeverity(x.severity, severity)) return false;
    if (sla === "overdue") return x.status === "open" && Boolean(x.dueDate && x.dueDate < now);
    return true;
  });
  const types = [...new Set(all.map((x) => x.type))];
  const filtered = Boolean(type || status || sla || severity);
  return (
    <>
      <PageHeader
        title="Exception queue"
        subtitle="Every automated fail opens one exception (deduped on type + entity + open). Closing requires a reason."
      />
      <form className="filters" method="get">
        <select name="type" defaultValue={type ?? ""}>
          <option value="">All types</option>
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select name="status" defaultValue={status ?? ""}>
          <option value="">All statuses</option>
          <option>open</option>
          <option>closed</option>
          <option>waived</option>
        </select>
        <select name="severity" defaultValue={severity ?? ""}>
          <option value="">All severities</option>
          <option value="attention">High + critical</option>
          <option value="critical">critical</option>
          <option value="high">high</option>
          <option value="medium">medium</option>
          <option value="low">low</option>
        </select>
        <select name="sla" defaultValue={sla ?? ""}>
          <option value="">All SLA</option>
          <option value="overdue">Overdue only</option>
        </select>
        <button className="btn" type="submit">
          Filter
        </button>
        {filtered ? (
          <Link href="/exceptions" className="btn btn-ghost">
            Clear
          </Link>
        ) : (
          <Link href="/overview" className="btn btn-ghost">
            Overview
          </Link>
        )}
      </form>
      <div className="card">
        <table className="data">
          <thead>
            <tr>
              <th>Type</th>
              <th>Severity</th>
              <th>Entity</th>
              <th>Owner</th>
              <th>Opened</th>
              <th>Due</th>
              <th>Status</th>
              <th>Rule</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => {
              const overdue = x.status === "open" && x.dueDate && x.dueDate < now;
              return (
                <tr key={x.id}>
                  <td>
                    <Link href={`/exceptions/${x.id}`}>{x.type}</Link>
                  </td>
                  <td>
                    <Tag tone={x.severity === "critical" || x.severity === "high" ? "bad" : "warn"}>
                      {x.severity}
                    </Tag>
                  </td>
                  <td>
                    {x.entityType} {x.entityId.slice(0, 8)}
                  </td>
                  <td>{x.owner}</td>
                  <td>{dt(x.openedAt)}</td>
                  <td className={overdue ? "overdue" : ""}>{dt(x.dueDate)}</td>
                  <td>
                    <Tag tone={x.status === "open" ? "warn" : "ok"}>{x.status}</Tag>
                  </td>
                  <td>{x.sourceRule}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

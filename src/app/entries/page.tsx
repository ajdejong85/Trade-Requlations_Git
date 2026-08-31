import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { PageHeader, SourceTag, Tag } from "@/components/Ui";
import { dt, money } from "@/lib/format";

export default async function EntriesPage() {
  const entries = await prisma.entry.findMany({
    orderBy: { entryDate: "desc" },
    include: { company: true, site: true, broker: true, lines: true, document: true },
  });
  return (
    <>
      <PageHeader
        title="Entries"
        subtitle="ACE and broker files share the same entry/line objects. Liquidation is unknown in v1."
      />
      <div className="card">
        <table className="data">
          <thead>
            <tr>
              <th>Entry</th>
              <th>Date</th>
              <th>Source</th>
              <th>IOR</th>
              <th>Site</th>
              <th>Broker</th>
              <th>Lines</th>
              <th>Duty paid (file)</th>
              <th>Est. duty</th>
              <th>Source file</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => {
              const est = e.lines.reduce((s, l) => s + (l.estimatedDuty ?? 0), 0);
              const hasEst = e.lines.some((l) => l.estimatedDuty != null);
              return (
                <tr key={e.id}>
                  <td>
                    <Link href={`/entries/${e.id}`}>{e.entryNumber}</Link>
                  </td>
                  <td>{dt(e.entryDate)}</td>
                  <td>
                    <SourceTag source={e.source} />
                  </td>
                  <td>{e.ior}</td>
                  <td>{e.site?.name ?? "—"}</td>
                  <td>{e.broker?.name ?? "—"}</td>
                  <td>{e.lines.length}</td>
                  <td>{money(e.dutyPaid)}</td>
                  <td>{hasEst ? money(est) : <Tag tone="warn">insufficient</Tag>}</td>
                  <td>
                    {e.document ? (
                      <Link href={`/ingest/${e.document.id}`}>{e.document.filename}</Link>
                    ) : (
                      <Tag tone="warn">not retained</Tag>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

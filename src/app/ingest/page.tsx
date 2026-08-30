import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { PageHeader, Tag } from "@/components/Ui";
import { IngestForm } from "@/components/IngestForm";
import { DOCUMENT_TYPE_LABELS, type DocumentType } from "@/lib/constants";
import { dt } from "@/lib/format";

export default async function IngestPage() {
  const [docs, brokers] = await Promise.all([
    prisma.document.findMany({ orderBy: { createdAt: "desc" }, include: { broker: true } }),
    prisma.broker.findMany(),
  ]);
  return (
    <>
      <PageHeader
        title="Ingest"
        subtitle="Upload or fetch source files. Spreadsheets map columns; low-confidence PDF/DOCX cannot post without accept."
      />
      <IngestForm brokers={brokers} />
      <div className="card" style={{ marginTop: 16 }}>
        <table className="data">
          <thead>
            <tr>
              <th>File</th>
              <th>Type</th>
              <th>Source</th>
              <th>Confidence</th>
              <th>Status</th>
              <th>Retained until</th>
              <th>Broker</th>
            </tr>
          </thead>
          <tbody>
            {docs.map((d) => (
              <tr key={d.id}>
                <td>
                  <Link href={`/ingest/${d.id}`}>{d.filename}</Link>
                </td>
                <td>{DOCUMENT_TYPE_LABELS[d.type as DocumentType] ?? d.type}</td>
                <td>{d.source}</td>
                <td>{d.confidence == null ? "—" : d.confidence.toFixed(2)}</td>
                <td>
                  <Tag
                    tone={d.status === "accepted" ? "ok" : d.status === "rejected" ? "bad" : "warn"}
                  >
                    {d.status}
                  </Tag>
                </td>
                <td>{dt(d.retainedUntil)}</td>
                <td>{d.broker?.name ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

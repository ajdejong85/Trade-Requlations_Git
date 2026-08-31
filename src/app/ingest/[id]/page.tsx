import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { PageHeader, SourceTag, Tag } from "@/components/Ui";
import { DocumentActions } from "@/components/DocumentActions";
import { parseJson } from "@/lib/format";
import { LOW_CONFIDENCE_THRESHOLD } from "@/lib/constants";
import { dt } from "@/lib/format";

export default async function IngestDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await prisma.document.findUnique({ where: { id }, include: { broker: true } });
  if (!doc) notFound();
  const extracted = parseJson<{
    headings?: string[];
    keyValues?: Record<string, string>;
    tables?: { headers: string[]; rowCount: number; preview: Record<string, string>[] }[];
    textPreview?: string;
  }>(doc.extractedJson, {});
  const mapping = parseJson<Record<string, string>>(doc.columnMapping, {});
  const warnings = parseJson<string[]>(doc.parseWarnings, []);
  const headers = extracted.tables?.[0]?.headers ?? [];
  const low = (doc.confidence ?? 1) < LOW_CONFIDENCE_THRESHOLD && headers.length === 0;
  const brokers = await prisma.broker.findMany();

  return (
    <>
      <PageHeader
        title={doc.filename}
        subtitle={`${doc.type} · hash ${doc.hash.slice(0, 12)}… · retained ${dt(doc.retainedUntil)}`}
        actions={
          <a className="btn btn-ghost" href={`/api/documents/${doc.id}/file`}>
            Download source
          </a>
        }
      />
      <div className="grid-3">
        <div className="card">
          <div className="metric-label">Status</div>
          <Tag tone={doc.status === "accepted" ? "ok" : doc.status === "rejected" ? "bad" : "warn"}>
            {doc.status}
          </Tag>
          <div className="metric-source">
            {doc.acceptedBy ? `Accepted by ${doc.acceptedBy} ${dt(doc.acceptedAt)}` : "Not posted"}
          </div>
        </div>
        <div className="card">
          <div className="metric-label">Confidence</div>
          <div className="metric-value">{doc.confidence?.toFixed(2) ?? "—"}</div>
          <SourceTag source={doc.source} />
        </div>
        <div className="card">
          <div className="metric-label">Broker / URL</div>
          <div>{doc.broker?.name ?? "—"}</div>
          <div className="muted">{doc.sourceUrl ?? "upload"}</div>
        </div>
      </div>
      {warnings.length ? (
        <div className="notice">Parse warnings: {warnings.join(" · ")}</div>
      ) : null}
      <DocumentActions
        id={doc.id}
        status={doc.status}
        lowConfidence={low}
        headers={headers}
        mapping={mapping}
        brokers={brokers}
        brokerId={doc.brokerId}
      />
      {extracted.headings?.length ? (
        <div className="card">
          <h3>Headings</h3>
          <ul>
            {extracted.headings.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {extracted.keyValues && Object.keys(extracted.keyValues).length ? (
        <div className="card">
          <h3>Key-values</h3>
          <dl className="kv">
            {Object.entries(extracted.keyValues).map(([k, v]) => (
              <span key={k} style={{ display: "contents" }}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </span>
            ))}
          </dl>
        </div>
      ) : null}
      {extracted.tables?.[0]?.preview ? (
        <div className="card">
          <h3>Extracted preview ({extracted.tables[0].rowCount} rows)</h3>
          <table className="data">
            <thead>
              <tr>
                {headers.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {extracted.tables[0].preview.map((row, i) => (
                <tr key={i}>
                  {headers.map((h) => (
                    <td key={h}>{row[h]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {extracted.textPreview ? (
        <div className="card">
          <h3>Text extract</h3>
          <pre style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>{extracted.textPreview}</pre>
        </div>
      ) : null}
    </>
  );
}

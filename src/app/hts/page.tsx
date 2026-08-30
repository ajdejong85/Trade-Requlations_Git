import { prisma } from "@/lib/prisma";
import { PageHeader, Tag } from "@/components/Ui";
import { dt } from "@/lib/format";
import { HtsRefresh } from "@/components/HtsRefresh";
import Link from "next/link";

export default async function HtsPage() {
  const [records, lines, jurisdictions] = await Promise.all([
    prisma.htsRecord.findMany({ orderBy: [{ edition: "desc" }, { code: "asc" }] }),
    prisma.line.findMany({ include: { entry: true, product: true } }),
    prisma.jurisdiction.findMany(),
  ]);
  return (
    <>
      <PageHeader
        title="HTS reference"
        subtitle="US snapshot is bundled. EU/UK/CA jurisdictions exist with the same schema and no fake tariff data. Validation uses the edition in force on the entry date."
        actions={<HtsRefresh />}
      />
      <div className="card">
        <h3>Jurisdictions</h3>
        <table className="data">
          <thead>
            <tr>
              <th>ID</th>
              <th>Name</th>
              <th>Data</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {jurisdictions.map((j) => (
              <tr key={j.id}>
                <td>{j.id}</td>
                <td>{j.name}</td>
                <td>
                  <Tag tone={j.dataSeeded ? "ok" : "warn"}>{j.dataSeeded ? "seeded" : "empty schema"}</Tag>
                </td>
                <td>{j.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h3>Line validation (edition in force on entry date)</h3>
        <table className="data">
          <thead>
            <tr>
              <th>Entry</th>
              <th>Date</th>
              <th>Line HTS</th>
              <th>SKU HTS</th>
              <th>Status</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <td>
                  <Link href={`/entries/${l.entryId}`}>{l.entry.entryNumber}</Link>
                </td>
                <td>{dt(l.entry.entryDate)}</td>
                <td>{l.hts}</td>
                <td>{l.product?.htsCode ?? "—"}</td>
                <td>
                  <Tag tone={l.htsStatus === "valid" ? "ok" : "bad"}>{l.htsStatus ?? "—"}</Tag>
                </td>
                <td>{l.htsNotes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h3>Bundled / stored HTS records</h3>
        <table className="data">
          <thead>
            <tr>
              <th>Code</th>
              <th>Edition</th>
              <th>Effective</th>
              <th>General</th>
              <th>Special</th>
              <th>Status</th>
              <th>Description / notes</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.id}>
                <td>{r.code}</td>
                <td>{r.edition}</td>
                <td>{dt(r.effectiveDate)}</td>
                <td>{r.generalRate}</td>
                <td>{r.specialRate ?? "—"}</td>
                <td>
                  <Tag tone={r.status === "valid" ? "ok" : "bad"}>{r.status}</Tag>
                </td>
                <td>
                  <div>{r.description}</div>
                  {r.chapterNotes ? <div className="muted">{r.chapterNotes}</div> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

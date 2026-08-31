import { prisma } from "@/lib/prisma";
import { PageHeader, Tag } from "@/components/Ui";
import { dt } from "@/lib/format";
import { entryScreeningCoverage } from "@/lib/screening";
import Link from "next/link";

export default async function ScreeningPage() {
  const [results, entries] = await Promise.all([
    prisma.screeningResult.findMany({ orderBy: { screenedAt: "desc" } }),
    prisma.entry.findMany(),
  ]);
  const coverage = [];
  for (const e of entries) {
    coverage.push({ entry: e, ...(await entryScreeningCoverage(e)) });
  }
  const covered = coverage.filter((c) => c.covered).length;
  return (
    <>
      <PageHeader
        title="Restricted-party screening"
        subtitle="Ingest only — no live SDN / Entity List / OFAC calls. Coverage = IOR and supplier screened within 30 days before entry date. Hits and potentials always open exceptions."
      />
      <div className="grid-3">
        <div className="card">
          <div className="metric-label">Entries covered</div>
          <div className="metric-value">
            {entries.length === 0 ? "Insufficient data" : `${covered} / ${entries.length}`}
          </div>
        </div>
        <div className="card">
          <div className="metric-label">Hits</div>
          <div className="metric-value">{results.filter((r) => r.result === "hit").length}</div>
        </div>
        <div className="card">
          <div className="metric-label">Potentials</div>
          <div className="metric-value">{results.filter((r) => r.result === "potential").length}</div>
        </div>
      </div>
      <div className="card">
        <h3>Entry coverage</h3>
        <table className="data">
          <thead>
            <tr>
              <th>Entry</th>
              <th>Date</th>
              <th>IOR</th>
              <th>Supplier</th>
              <th>IOR 30d</th>
              <th>Supplier 30d</th>
              <th>Covered</th>
            </tr>
          </thead>
          <tbody>
            {coverage.map((c) => (
              <tr key={c.entry.id}>
                <td>
                  <Link href={`/entries/${c.entry.id}`}>{c.entry.entryNumber}</Link>
                </td>
                <td>{dt(c.entry.entryDate)}</td>
                <td>{c.entry.ior ?? "—"}</td>
                <td>{c.entry.supplierName ?? "—"}</td>
                <td>
                  <Tag tone={c.iorOk ? "ok" : "bad"}>{c.iorOk ? "yes" : "no"}</Tag>
                </td>
                <td>
                  <Tag tone={c.supplierOk ? "ok" : "bad"}>{c.supplierOk ? "yes" : "no"}</Tag>
                </td>
                <td>
                  <Tag tone={c.covered ? "ok" : "warn"}>{c.covered ? "yes" : "no"}</Tag>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h3>Ingested results</h3>
        <table className="data">
          <thead>
            <tr>
              <th>Party</th>
              <th>Role</th>
              <th>List</th>
              <th>Result</th>
              <th>Screened</th>
              <th>Source file</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.id}>
                <td>{r.party}</td>
                <td>{r.role}</td>
                <td>{r.listName}</td>
                <td>
                  <Tag tone={r.result === "clear" ? "ok" : r.result === "hit" ? "bad" : "warn"}>
                    {r.result}
                  </Tag>
                </td>
                <td>{dt(r.screenedAt)}</td>
                <td>{r.sourceFile}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

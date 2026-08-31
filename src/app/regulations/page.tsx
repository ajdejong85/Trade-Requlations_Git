import { prisma } from "@/lib/prisma";
import { PageHeader, Tag } from "@/components/Ui";
import { dt, parseJson } from "@/lib/format";

export default async function RegulationsPage() {
  const regs = await prisma.regulation.findMany({
    orderBy: [{ status: "asc" }, { impactRank: "asc" }, { effectiveDate: "asc" }],
  });
  return (
    <>
      <PageHeader
        title="Regulatory radar"
        subtitle="In-force and upcoming US import regimes. Upcoming = future effective date or proposed/pending. Ingest PDF/DOCX/CSV to add more."
      />
      <div className="card">
        <table className="data">
          <thead>
            <tr>
              <th>Status</th>
              <th>Citation</th>
              <th>Title</th>
              <th>Effective</th>
              <th>Chapters</th>
              <th>Programs</th>
              <th>Impact</th>
            </tr>
          </thead>
          <tbody>
            {regs.map((r) => (
              <tr key={r.id}>
                <td>
                  <Tag
                    tone={r.status === "active" ? "ok" : r.status === "upcoming" ? "warn" : "neutral"}
                  >
                    {r.status}
                  </Tag>
                </td>
                <td>
                  {r.sourceUrl ? (
                    <a href={r.sourceUrl} target="_blank" rel="noreferrer">
                      {r.citation}
                    </a>
                  ) : (
                    r.citation
                  )}
                </td>
                <td>{r.title}</td>
                <td>{dt(r.effectiveDate)}</td>
                <td>{parseJson<string[]>(r.relatedHtsChapters, []).join(", ")}</td>
                <td>{parseJson<string[]>(r.relatedPrograms, []).join(", ")}</td>
                <td>{r.impactNotes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

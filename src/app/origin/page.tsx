import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { PageHeader, Tag } from "@/components/Ui";

export default async function OriginPage() {
  const checks = await prisma.originCheck.findMany({
    include: { line: { include: { entry: true } } },
    orderBy: { id: "desc" },
  });
  return (
    <>
      <PageHeader
        title="Origin & FTA evidence"
        subtitle="Evidence-based only — not a legal rules-of-origin engine. SPI without origin fails. SPI without supplier declaration or COO is an exception. Missing origin is always an exception."
      />
      <div className="card">
        <table className="data">
          <thead>
            <tr>
              <th>Entry</th>
              <th>SKU / HTS</th>
              <th>SPI</th>
              <th>Origin</th>
              <th>Declaration</th>
              <th>COO</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {checks.map((c) => (
              <tr key={c.id}>
                <td>
                  {c.line ? (
                    <Link href={`/entries/${c.line.entryId}`}>{c.line.entry.entryNumber}</Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td>
                  {c.line?.sku ?? "—"} / {c.line?.hts ?? "—"}
                </td>
                <td>{c.claimedSpi ?? "—"}</td>
                <td>{c.origin ?? "—"}</td>
                <td>
                  <Tag tone={c.supplierDeclarationPresent ? "ok" : "warn"}>
                    {c.supplierDeclarationPresent ? "present" : "missing"}
                  </Tag>
                </td>
                <td>
                  <Tag tone={c.cooPresent ? "ok" : "warn"}>{c.cooPresent ? "present" : "missing"}</Tag>
                </td>
                <td>
                  <Tag
                    tone={c.result === "qualified" ? "ok" : c.result === "not" ? "bad" : "warn"}
                  >
                    {c.result}
                  </Tag>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { PageHeader, SourceTag, Tag } from "@/components/Ui";
import { dt } from "@/lib/format";
import { ProductEdit } from "@/components/ProductEdit";

export default async function ProductDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = await prisma.product.findUnique({
    where: { id },
    include: { lines: { include: { entry: true } } },
  });
  if (!product) notFound();
  const audit = await prisma.auditEvent.findMany({
    where: { entityType: "Product", entityId: product.id },
    orderBy: { timestamp: "desc" },
  });
  return (
    <>
      <PageHeader title={product.sku} subtitle={product.description} />
      <div className="grid-2">
        <div className="card">
          <dl className="kv">
            <dt>Jurisdiction</dt>
            <dd>{product.jurisdiction}</dd>
            <dt>HTS</dt>
            <dd>{product.htsCode ?? "—"}</dd>
            <dt>Tariff edition</dt>
            <dd>
              {product.tariffEdition ?? "—"} / {dt(product.tariffEffectiveDate)}
            </dd>
            <dt>Origin</dt>
            <dd>{product.originCountry ?? "—"}</dd>
            <dt>ECCN</dt>
            <dd>{product.eccn ?? "—"}</dd>
            <dt>Programs</dt>
            <dd>{product.preferencePrograms ?? "—"}</dd>
            <dt>Valuation notes</dt>
            <dd>{product.valuationNotes ?? "—"}</dd>
            <dt>Last reviewed</dt>
            <dd>
              {product.lastReviewedBy ?? "—"} {dt(product.lastReviewedAt)}
            </dd>
          </dl>
        </div>
        <ProductEdit product={product} />
      </div>
      <div className="card">
        <h3>Entry lines using this SKU</h3>
        <table className="data">
          <thead>
            <tr>
              <th>Entry</th>
              <th>Source</th>
              <th>Line HTS</th>
              <th>Diverge</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {product.lines.map((l) => (
              <tr key={l.id}>
                <td>
                  <Link href={`/entries/${l.entryId}`}>{l.entry.entryNumber}</Link>
                </td>
                <td>
                  <SourceTag source={l.entry.source} />
                </td>
                <td>{l.hts}</td>
                <td>
                  {product.htsCode && l.hts && product.htsCode !== l.hts ? (
                    <Tag tone="bad">divergence</Tag>
                  ) : (
                    <Tag tone="ok">match</Tag>
                  )}
                </td>
                <td>{dt(l.entry.entryDate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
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

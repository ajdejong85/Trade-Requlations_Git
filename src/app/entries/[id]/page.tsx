import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { PageHeader, SourceTag, Tag } from "@/components/Ui";
import { dt, money, parseJson } from "@/lib/format";
import { LinkSku } from "@/components/LinkSku";

export default async function EntryDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const entry = await prisma.entry.findUnique({
    where: { id },
    include: {
      company: true,
      site: true,
      broker: true,
      document: true,
      lines: { include: { product: true, originChecks: true } },
    },
  });
  if (!entry) notFound();
  const skus = await prisma.product.findMany({ select: { sku: true } });
  const audit = await prisma.auditEvent.findMany({
    where: { OR: [{ entityType: "Entry", entityId: entry.id }, { documentId: entry.documentId ?? "__none__" }] },
    orderBy: { timestamp: "desc" },
    take: 50,
  });
  const exceptions = await prisma.exception.findMany({
    where: {
      OR: [
        { entityType: "Entry", entityId: entry.id },
        { entityId: { in: entry.lines.map((l) => l.id) } },
      ],
    },
  });
  return (
    <>
      <PageHeader
        title={`Entry ${entry.entryNumber}`}
        subtitle={`${entry.company.name} · ${entry.jurisdiction} · liquidation ${entry.liquidationStatus}`}
        actions={<SourceTag source={entry.source} />}
      />
      <div className="card">
        <dl className="kv">
          <dt>IOR</dt>
          <dd>{entry.ior}</dd>
          <dt>Date</dt>
          <dd>{dt(entry.entryDate)}</dd>
          <dt>Port / mode</dt>
          <dd>
            {entry.port ?? "—"} / {entry.mode ?? "—"}
          </dd>
          <dt>Site / broker</dt>
          <dd>
            {entry.site?.name ?? "—"} / {entry.broker?.name ?? "—"}
          </dd>
          <dt>Supplier</dt>
          <dd>{entry.supplierName ?? "—"}</dd>
          <dt>Duty paid (file)</dt>
          <dd>{money(entry.dutyPaid)}</dd>
          <dt>MPF / HMF</dt>
          <dd>
            {money(entry.mpf)} / {money(entry.hmf)}
          </dd>
          <dt>Source file</dt>
          <dd>
            {entry.document ? (
              <Link href={`/ingest/${entry.document.id}`}>{entry.document.filename}</Link>
            ) : (
              "not retained"
            )}
          </dd>
        </dl>
      </div>
      <div className="card">
        <h3>Lines</h3>
        <table className="data">
          <thead>
            <tr>
              <th>SKU</th>
              <th>HTS</th>
              <th>HTS status</th>
              <th>Origin</th>
              <th>SPI</th>
              <th>Qty</th>
              <th>Invoice</th>
              <th>Entered</th>
              <th>Dutiable</th>
              <th>Book rate</th>
              <th>Est. duty</th>
              <th>File duty</th>
              <th>Valuation</th>
              <th>Flags</th>
            </tr>
          </thead>
          <tbody>
            {entry.lines.map((l) => (
              <tr key={l.id}>
                <td>
                  {l.product ? <Link href={`/products/${l.product.id}`}>{l.sku}</Link> : l.sku ?? "—"}
                  <LinkSku lineId={l.id} skus={skus.map((s) => s.sku)} />
                </td>
                <td>{l.hts ?? "—"}</td>
                <td>
                  <Tag
                    tone={
                      l.htsStatus === "valid" ? "ok" : l.htsStatus === "replaced" || l.htsStatus === "invalid" ? "bad" : "warn"
                    }
                  >
                    {l.htsStatus ?? "—"}
                  </Tag>
                </td>
                <td>{l.originCountry ?? "—"}</td>
                <td>{l.spi ?? "—"}</td>
                <td>
                  {l.qty ?? "—"} {l.uom ?? ""}
                </td>
                <td>{money(l.invoiceValue)}</td>
                <td>{money(l.enteredValue)}</td>
                <td>
                  {money(l.dutiableValue)} <SourceTag source={l.dutiableSource} />
                </td>
                <td>{l.bookRate == null ? "—" : `${(l.bookRate * 100).toFixed(2)}%`}</td>
                <td>
                  {money(l.estimatedDuty)} <SourceTag source={l.dutyLabel} />
                </td>
                <td>{money(l.dutyAmount)}</td>
                <td>
                  <Tag tone={l.valuationStatus === "complete" ? "ok" : "bad"}>{l.valuationStatus ?? "—"}</Tag>
                  <div className="muted">{parseJson<string[]>(l.valuationMissing, []).join(", ")}</div>
                </td>
                <td>
                  {l.adFlag ? <Tag tone="warn">AD</Tag> : null} {l.cvdFlag ? <Tag tone="warn">CVD</Tag> : null}{" "}
                  {l.flag301 ? <Tag tone="warn">301</Tag> : null} {l.flag232 ? <Tag tone="warn">232</Tag> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h3>Exceptions on this entry</h3>
        <ul>
          {exceptions.map((x) => (
            <li key={x.id}>
              <Link href={`/exceptions/${x.id}`}>
                {x.type} · {x.status} · {x.severity}
              </Link>
            </li>
          ))}
          {exceptions.length === 0 ? <li className="muted">None</li> : null}
        </ul>
      </div>
      <div className="card">
        <h3>Audit</h3>
        <table className="data">
          <thead>
            <tr>
              <th>When</th>
              <th>Actor</th>
              <th>Entity</th>
              <th>Field</th>
              <th>Reason</th>
            </tr>
          </thead>
          <tbody>
            {audit.map((a) => (
              <tr key={a.id}>
                <td>{a.timestamp.toISOString()}</td>
                <td>{a.actor}</td>
                <td>
                  {a.entityType} {a.entityId.slice(0, 8)}
                </td>
                <td>{a.field}</td>
                <td>{a.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

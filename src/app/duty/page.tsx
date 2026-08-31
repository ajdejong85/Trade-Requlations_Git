import { prisma } from "@/lib/prisma";
import { PageHeader, SourceTag, Tag } from "@/components/Ui";
import { money, pct } from "@/lib/format";
import { residualExposure } from "@/lib/duty";
import Link from "next/link";

export default async function DutyPage() {
  const lines = await prisma.line.findMany({
    include: { entry: true, product: true },
    orderBy: { createdAt: "desc" },
  });
  const byHts = new Map<string, { est: number; file: number; residual: number; n: number }>();
  const byOrigin = new Map<string, { est: number; file: number; residual: number; n: number }>();
  const byIor = new Map<string, { est: number; file: number; residual: number; n: number }>();
  const bySku = new Map<string, { est: number; file: number; residual: number; n: number }>();
  const bySpi = new Map<string, { est: number; file: number; residual: number; n: number }>();

  function add(map: Map<string, { est: number; file: number; residual: number; n: number }>, key: string, est: number, file: number, res: number) {
    const cur = map.get(key) ?? { est: 0, file: 0, residual: 0, n: 0 };
    cur.est += est;
    cur.file += file;
    cur.residual += res;
    cur.n += 1;
    map.set(key, cur);
  }

  for (const l of lines) {
    const est = l.estimatedDuty ?? 0;
    const file = l.dutyAmount ?? 0;
    const res = residualExposure(l.estimatedDuty, l.dutyAmount);
    add(byHts, l.hts || "unknown", est, file, res);
    add(byOrigin, l.originCountry || "unknown", est, file, res);
    add(byIor, l.entry.ior || "unknown", est, file, res);
    add(bySku, l.sku || "unlinked", est, file, res);
    add(bySpi, l.spi || "(no SPI)", est, file, res);
  }

  function table(title: string, map: Map<string, { est: number; file: number; residual: number; n: number }>) {
    return (
      <div className="card">
        <h3>{title}</h3>
        <table className="data">
          <thead>
            <tr>
              <th>Key</th>
              <th>Lines</th>
              <th>Estimated duty</th>
              <th>File duty</th>
              <th>Residual (est &gt; paid)</th>
            </tr>
          </thead>
          <tbody>
            {[...map.entries()].map(([k, v]) => (
              <tr key={k}>
                <td>{k}</td>
                <td>{v.n}</td>
                <td>{money(v.est)}</td>
                <td>{money(v.file)}</td>
                <td>{money(v.residual)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Duty exposure"
        subtitle="Dutiable value prefers invoice + assists + packing + royalties when those fields exist; else entered; else invoice. Never silently mixed. Estimated duty = dutiable × book rate for the HTS edition in force."
      />
      <div className="card">
        <table className="data">
          <thead>
            <tr>
              <th>Entry</th>
              <th>Source</th>
              <th>SKU</th>
              <th>HTS</th>
              <th>Dutiable</th>
              <th>Book rate</th>
              <th>File rate</th>
              <th>Est. duty</th>
              <th>File duty</th>
              <th>Delta</th>
              <th>Flags</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const delta =
                l.estimatedDuty != null && l.dutyAmount != null ? Math.abs(l.estimatedDuty - l.dutyAmount) : null;
              return (
                <tr key={l.id}>
                  <td>
                    <Link href={`/entries/${l.entryId}`}>{l.entry.entryNumber}</Link>
                  </td>
                  <td>
                    <SourceTag source={l.entry.source} />
                  </td>
                  <td>{l.sku ?? "—"}</td>
                  <td>{l.hts ?? "—"}</td>
                  <td>
                    {money(l.dutiableValue)} <SourceTag source={l.dutiableSource} />
                  </td>
                  <td>{l.bookRate == null ? <Tag tone="warn">no book rate</Tag> : pct(l.bookRate)}</td>
                  <td>{l.dutyRateUsed == null ? "—" : pct(l.dutyRateUsed)}</td>
                  <td>
                    {money(l.estimatedDuty)} <SourceTag source={l.dutyLabel} />
                  </td>
                  <td>{money(l.dutyAmount)}</td>
                  <td>
                    {delta == null ? "—" : money(delta)}{" "}
                    {delta != null && delta > 0.5 ? <Tag tone="warn">rate mismatch</Tag> : null}
                  </td>
                  <td>
                    {l.adFlag ? <Tag tone="warn">AD</Tag> : null}
                    {l.cvdFlag ? <Tag tone="warn">CVD</Tag> : null}
                    {l.flag301 ? <Tag tone="warn">301</Tag> : null}
                    {l.flag232 ? <Tag tone="warn">232</Tag> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="grid-2">
        {table("By HTS", byHts)}
        {table("By origin", byOrigin)}
        {table("By IOR", byIor)}
        {table("By SKU", bySku)}
      </div>
      {table("By preference program (SPI)", bySpi)}
    </>
  );
}

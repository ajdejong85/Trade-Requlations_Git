import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/Ui";
import { dt } from "@/lib/format";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const products = await prisma.product.findMany({
    where: q
      ? {
          OR: [
            { sku: { contains: q } },
            { description: { contains: q } },
            { htsCode: { contains: q } },
          ],
        }
      : undefined,
    orderBy: { sku: "asc" },
    include: { _count: { select: { lines: true } } },
  });
  return (
    <>
      <PageHeader
        title="Product master"
        subtitle="SKU is the system of record for HTS, origin, and ECCN. Entry lines may diverge — that opens an exception."
      />
      <form className="filters" method="get">
        <input name="q" defaultValue={q} placeholder="Search SKU, description, HTS" />
        <button className="btn" type="submit">
          Search
        </button>
      </form>
      <div className="card">
        <table className="data">
          <thead>
            <tr>
              <th>SKU</th>
              <th>Description</th>
              <th>HTS</th>
              <th>Edition</th>
              <th>Origin</th>
              <th>ECCN</th>
              <th>Programs</th>
              <th>Reviewed</th>
              <th>Lines</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link href={`/products/${p.id}`}>{p.sku}</Link>
                </td>
                <td>{p.description}</td>
                <td>{p.htsCode ?? "—"}</td>
                <td>{p.tariffEdition ?? "—"}</td>
                <td>{p.originCountry ?? "—"}</td>
                <td>{p.eccn ?? "—"}</td>
                <td>{p.preferencePrograms ?? "—"}</td>
                <td>
                  {p.lastReviewedBy ?? "—"} {dt(p.lastReviewedAt)}
                </td>
                <td>{p._count.lines}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

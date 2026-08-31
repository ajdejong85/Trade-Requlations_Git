import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/Ui";
import { KpiDashboard } from "@/components/KpiDashboard";
import { computeAndStoreKpis } from "@/lib/kpis";
import { KpiRefresh } from "@/components/KpiRefresh";
import Link from "next/link";

export default async function KpisPage({
  searchParams,
}: {
  searchParams: Promise<{ dept?: string }>;
}) {
  const { dept } = await searchParams;
  let rows = await prisma.kpiSnapshot.findMany({ orderBy: { metricKey: "asc" } });
  if (rows.length === 0) {
    try {
      await computeAndStoreKpis();
      rows = await prisma.kpiSnapshot.findMany({ orderBy: { metricKey: "asc" } });
    } catch {
      rows = [];
    }
  }
  return (
    <>
      <PageHeader
        title="KPI dashboards"
        subtitle="Legal, Operations, Board, and Finance. Click a metric to open the records behind it. Values are computed from retained records — never invented."
        actions={
          <>
            <Link href="/overview" className="btn btn-ghost">
              Overview
            </Link>
            <KpiRefresh />
          </>
        }
      />
      <KpiDashboard
        initialTab={dept}
        rows={rows.map((r) => ({
          department: r.department,
          metricKey: r.metricKey,
          value: r.value,
          insufficient: r.insufficient,
          unit: r.unit,
          numerator: r.numerator,
          denominator: r.denominator,
          source: r.source,
          formula: r.formula,
          breakdown: r.breakdown,
        }))}
      />
    </>
  );
}

import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/Ui";
import { KpiDashboard } from "@/components/KpiDashboard";
import { computeAndStoreKpis } from "@/lib/kpis";
import { KpiRefresh } from "@/components/KpiRefresh";

export default async function KpisPage() {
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
        subtitle="Legal, Operations, Board, and Finance. Values are computed from retained records — never invented."
        actions={<KpiRefresh />}
      />
      <KpiDashboard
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

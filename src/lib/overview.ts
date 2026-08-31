import { prisma } from "./prisma";
import { computeAndStoreKpis } from "./kpis";
import { HEALTH_COMPONENT_HREF, KPI_PERIOD_DAYS, UPCOMING_REG_DAYS } from "./constants";
import { parseJson } from "./format";

export type OverviewMetric = {
  key: string;
  value: number | null;
  insufficient: boolean;
  unit: string | null;
  numerator: number | null;
  denominator: number | null;
  formula: string;
  source: string;
};

export type HealthComponent = {
  key: string;
  weight: number;
  value: number | null;
  insufficient: boolean;
  href: string;
};

export type OverviewData = {
  companyName: string | null;
  iorNumber: string | null;
  periodDays: number;
  periodStart: string | null;
  periodEnd: string | null;
  health: {
    score: number | null;
    insufficient: boolean;
    formula: string;
    components: HealthComponent[];
  };
  attention: {
    openExceptions: number;
    overdue: number;
    highOrCritical: number;
    upcomingRegs: number;
  };
  exceptionsByType: { type: string; count: number }[];
  exceptionsBySeverity: { severity: string; count: number }[];
  recentOpen: {
    id: string;
    type: string;
    severity: string;
    openedAt: string;
    dueDate: string | null;
    owner: string | null;
  }[];
  duty: {
    paid: OverviewMetric;
    estimated: OverviewMetric;
    exposure: OverviewMetric;
    byMonth: { name: string; value: number }[];
    byOrigin: { name: string; value: number }[];
  };
  coverage: {
    screening: OverviewMetric;
    origin: OverviewMetric;
    htsFail: OverviewMetric;
    alignment: OverviewMetric;
    valuation: OverviewMetric;
    openGaps: number;
  };
  counts: {
    entries: number;
    lines: number;
    products: number;
    documents: number;
  };
  upcomingRegs: {
    id: string;
    title: string;
    citation: string;
    effectiveDate: string | null;
    impactRank: number;
  }[];
};

function metricFrom(
  row:
    | {
        metricKey: string;
        value: number | null;
        insufficient: boolean;
        unit: string | null;
        numerator: number | null;
        denominator: number | null;
        formula: string;
        source: string;
      }
    | undefined,
  fallbackKey: string,
): OverviewMetric {
  if (!row) {
    return {
      key: fallbackKey,
      value: null,
      insufficient: true,
      unit: null,
      numerator: null,
      denominator: null,
      formula: "No KPI snapshot yet",
      source: "kpi_snapshots",
    };
  }
  return {
    key: row.metricKey,
    value: row.value,
    insufficient: row.insufficient,
    unit: row.unit,
    numerator: row.numerator,
    denominator: row.denominator,
    formula: row.formula,
    source: row.source,
  };
}

export async function loadOverview(): Promise<OverviewData> {
  let snapshots = await prisma.kpiSnapshot.findMany({ orderBy: { metricKey: "asc" } });
  if (snapshots.length === 0) {
    try {
      await computeAndStoreKpis();
      snapshots = await prisma.kpiSnapshot.findMany({ orderBy: { metricKey: "asc" } });
    } catch {
      snapshots = [];
    }
  }

  const byKey = new Map(snapshots.map((s) => [s.metricKey, s]));
  const healthRow = byKey.get("program_health");
  const rawComps = parseJson<
    { key: string; weight: number; value: number | null; insufficient: boolean }[]
  >(healthRow?.breakdown, []);

  const now = new Date();
  const upcomingHorizon = new Date();
  upcomingHorizon.setDate(upcomingHorizon.getDate() + UPCOMING_REG_DAYS);

  const [
    company,
    openExceptions,
    upcomingRegs,
    entries,
    lines,
    products,
    documents,
    openGaps,
  ] = await Promise.all([
    prisma.company.findFirst(),
    prisma.exception.findMany({ where: { status: "open" }, orderBy: { openedAt: "desc" } }),
    prisma.regulation.findMany({
      where: {
        status: "upcoming",
        effectiveDate: { lte: upcomingHorizon },
      },
      orderBy: [{ impactRank: "asc" }, { effectiveDate: "asc" }],
    }),
    prisma.entry.count(),
    prisma.line.count(),
    prisma.product.count(),
    prisma.document.count(),
    prisma.gap.count({ where: { NOT: { alignment: "aligned" } } }),
  ]);

  const overdue = openExceptions.filter((x) => x.dueDate && x.dueDate < now).length;
  const highOrCritical = openExceptions.filter((x) => x.severity === "high" || x.severity === "critical").length;

  const byType = new Map<string, number>();
  const bySev = new Map<string, number>();
  for (const x of openExceptions) {
    byType.set(x.type, (byType.get(x.type) ?? 0) + 1);
    bySev.set(x.severity, (bySev.get(x.severity) ?? 0) + 1);
  }

  const financeBreak = parseJson<{
    byHts?: Record<string, number>;
    byOrigin?: Record<string, number>;
    byMonth?: Record<string, number>;
  }>(byKey.get("duty_by_hts_origin_month")?.breakdown, {});

  const originMetric = metricFrom(undefined, "origin_fta_evidence");
  const originComp = rawComps.find((c) => c.key === "origin_fta_evidence");
  if (originComp) {
    originMetric.value = originComp.insufficient || originComp.value == null ? null : originComp.value / 100;
    originMetric.insufficient = originComp.insufficient;
    originMetric.unit = "ratio";
    originMetric.formula = "FTA claims with evidence + non-claim lines with origin / lines";
    originMetric.source = "origin_checks + lines";
  }

  const screeningComp = rawComps.find((c) => c.key === "screening_coverage");
  const screeningMetric = metricFrom(undefined, "screening_coverage");
  if (screeningComp) {
    screeningMetric.value =
      screeningComp.insufficient || screeningComp.value == null ? null : screeningComp.value / 100;
    screeningMetric.insufficient = screeningComp.insufficient;
    screeningMetric.unit = "ratio";
    screeningMetric.formula = "entries meeting 30-day IOR+supplier screen / entries";
    screeningMetric.source = "screening_results + entries";
  }

  const valComp = rawComps.find((c) => c.key === "valuation_completeness");
  const valuationMetric = metricFrom(undefined, "valuation_completeness");
  if (valComp) {
    valuationMetric.value = valComp.insufficient || valComp.value == null ? null : valComp.value / 100;
    valuationMetric.insufficient = valComp.insufficient;
    valuationMetric.unit = "ratio";
    valuationMetric.formula = "complete lines / lines";
    valuationMetric.source = "valuation_checks";
  }

  return {
    companyName: company?.name ?? null,
    iorNumber: company?.iorNumber ?? null,
    periodDays: KPI_PERIOD_DAYS,
    periodStart: healthRow?.periodStart.toISOString() ?? snapshots[0]?.periodStart.toISOString() ?? null,
    periodEnd: healthRow?.periodEnd.toISOString() ?? snapshots[0]?.periodEnd.toISOString() ?? null,
    health: {
      score: healthRow?.insufficient ? null : (healthRow?.value ?? null),
      insufficient: healthRow?.insufficient ?? snapshots.length === 0,
      formula:
        healthRow?.formula ??
        "Classification 20% + Valuation 15% + Origin/FTA 15% + Screening 15% + Policy 15% + Hygiene 10% + Recordkeeping 10%; drop missing and renormalize",
      components: rawComps.map((c) => ({
        ...c,
        href: HEALTH_COMPONENT_HREF[c.key] ?? "/kpis?dept=board",
      })),
    },
    attention: {
      openExceptions: openExceptions.length,
      overdue,
      highOrCritical,
      upcomingRegs: upcomingRegs.length,
    },
    exceptionsByType: [...byType.entries()]
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count),
    exceptionsBySeverity: ["critical", "high", "medium", "low"]
      .filter((s) => bySev.has(s))
      .map((severity) => ({ severity, count: bySev.get(severity) ?? 0 })),
    recentOpen: openExceptions.slice(0, 6).map((x) => ({
      id: x.id,
      type: x.type,
      severity: x.severity,
      openedAt: x.openedAt.toISOString(),
      dueDate: x.dueDate?.toISOString() ?? null,
      owner: x.owner,
    })),
    duty: {
      paid: metricFrom(byKey.get("duty_paid"), "duty_paid"),
      estimated: metricFrom(byKey.get("duty_estimated"), "duty_estimated"),
      exposure: metricFrom(byKey.get("duty_exposure"), "duty_exposure"),
      byMonth: Object.entries(financeBreak.byMonth ?? {}).map(([name, value]) => ({ name, value })),
      byOrigin: Object.entries(financeBreak.byOrigin ?? {})
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6),
    },
    coverage: {
      screening: screeningMetric,
      origin: originMetric,
      htsFail: metricFrom(byKey.get("hts_fail_rate"), "hts_fail_rate"),
      alignment: metricFrom(byKey.get("alignment_score"), "alignment_score"),
      valuation: valuationMetric,
      openGaps,
    },
    counts: { entries, lines, products, documents },
    upcomingRegs: upcomingRegs.map((r) => ({
      id: r.id,
      title: r.title,
      citation: r.citation,
      effectiveDate: r.effectiveDate?.toISOString() ?? null,
      impactRank: r.impactRank,
    })),
  };
}

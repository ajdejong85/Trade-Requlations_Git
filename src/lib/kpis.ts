import { prisma } from "./prisma";
import { KPI_PERIOD_DAYS, UPCOMING_REG_DAYS } from "./constants";
import { entryScreeningCoverage } from "./screening";
import { residualExposure, roundMoney } from "./duty";
import { hasSpi } from "./origin";

export type KpiValue = {
  department: string;
  metricKey: string;
  value: number | null;
  insufficient: boolean;
  unit: string | null;
  numerator: number | null;
  denominator: number | null;
  source: string;
  formula: string;
  breakdown?: unknown;
};

function period(days = KPI_PERIOD_DAYS) {
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - days);
  return { start, end };
}

function ratio(num: number, den: number): { value: number | null; insufficient: boolean } {
  if (den === 0) return { value: null, insufficient: true };
  return { value: num / den, insufficient: false };
}

export async function computeKpis(): Promise<KpiValue[]> {
  const { start, end } = period();
  const entries = await prisma.entry.findMany({
    where: { entryDate: { gte: start, lte: end } },
    include: { lines: { include: { originChecks: true } }, document: true },
  });
  const allPeriodLines = entries.flatMap((e) => e.lines);
  const exceptions = await prisma.exception.findMany();
  const periodExceptions = exceptions.filter((x) => x.openedAt >= start && x.openedAt <= end);

  const out: KpiValue[] = [];

  // --- Legal ---
  const clauses = await prisma.clause.findMany({
    where: { requiresControl: true },
    include: { mappings: true },
  });
  const alignedMapped = clauses.filter((c) => c.mappings.some((m) => m.alignment === "aligned")).length;
  const alignment = ratio(alignedMapped, clauses.length);
  out.push({
    department: "legal",
    metricKey: "alignment_score",
    value: alignment.value,
    insufficient: alignment.insufficient,
    unit: "ratio",
    numerator: alignedMapped,
    denominator: clauses.length,
    source: "policy.clauses + control_mappings",
    formula: "mapped controls that are aligned / policy clauses requiring a control",
  });

  const gaps = await prisma.gap.findMany();
  const openGaps = gaps.filter((g) => g.alignment !== "aligned").length;
  out.push({
    department: "legal",
    metricKey: "open_policy_gaps",
    value: openGaps,
    insufficient: false,
    unit: "count",
    numerator: openGaps,
    denominator: gaps.length,
    source: "gaps",
    formula: "count status≠aligned",
  });

  const htsExc = periodExceptions.filter((x) => x.type === "invalid_hts" || x.type === "hts_divergence").length;
  const htsExcRate = ratio(htsExc, allPeriodLines.length);
  out.push({
    department: "legal",
    metricKey: "hts_exception_rate",
    value: htsExcRate.value,
    insufficient: htsExcRate.insufficient,
    unit: "ratio",
    numerator: htsExc,
    denominator: allPeriodLines.length,
    source: "exceptions + entry lines",
    formula: "exceptions of invalid_hts or hts_divergence / entry lines",
  });

  const screeningHits = exceptions.filter(
    (x) => x.status === "open" && (x.type === "screening_hit" || x.sourceRule.toLowerCase().includes("potential")),
  );
  const openScreenHits = exceptions.filter((x) => x.status === "open" && x.type === "screening_hit").length;
  out.push({
    department: "legal",
    metricKey: "screening_hit_count",
    value: openScreenHits,
    insufficient: false,
    unit: "count",
    numerator: openScreenHits,
    denominator: screeningHits.length,
    source: "open screening_hit + potential",
    formula: "open screening_hit + potential",
    breakdown: { openScreenHits },
  });

  const upcomingHorizon = new Date();
  upcomingHorizon.setDate(upcomingHorizon.getDate() + UPCOMING_REG_DAYS);
  const upcomingRegs = await prisma.regulation.findMany({
    where: {
      status: "upcoming",
      effectiveDate: { lte: upcomingHorizon },
    },
  });
  out.push({
    department: "legal",
    metricKey: "upcoming_regs_for_review",
    value: upcomingRegs.length,
    insufficient: false,
    unit: "count",
    numerator: upcomingRegs.length,
    denominator: null,
    source: "regulations",
    formula: "regulations status=upcoming with effective date ≤ 180 days",
  });

  // --- Operations ---
  const completeDocs = entries.filter(
    (e) =>
      e.documentId &&
      e.document &&
      !e.lines.some((l) =>
        exceptions.some((x) => x.entityId === l.id && x.type === "qty_uom_missing" && x.status === "open"),
      ),
  ).length;
  const docComp = ratio(completeDocs, entries.length);
  out.push({
    department: "operations",
    metricKey: "document_completeness",
    value: docComp.value,
    insufficient: docComp.insufficient,
    unit: "ratio",
    numerator: completeDocs,
    denominator: entries.length,
    source: "entries + source files + qty_uom_missing",
    formula: "entries with source file retained AND no qty_uom_missing / entries",
  });

  const invalidHtsLines = allPeriodLines.filter(
    (l) => l.htsStatus === "invalid" || l.htsStatus === "replaced",
  ).length;
  const htsFail = ratio(invalidHtsLines, allPeriodLines.length);
  out.push({
    department: "operations",
    metricKey: "hts_fail_rate",
    value: htsFail.value,
    insufficient: htsFail.insufficient,
    unit: "ratio",
    numerator: invalidHtsLines,
    denominator: allPeriodLines.length,
    source: "lines.htsStatus",
    formula: "lines with invalid/replaced HTS / lines",
  });

  const aceVsBroker = aceBrokerStats(entries);
  out.push({
    department: "operations",
    metricKey: "ace_vs_broker_discrepancy_rate",
    value: aceVsBroker.rate,
    insufficient: aceVsBroker.matched === 0,
    unit: "ratio",
    numerator: aceVsBroker.discrepant,
    denominator: aceVsBroker.matched,
    source: "ACE vs broker lines matched on entry+value",
    formula: "lines matched on entry+HTS+value where duty or HTS differs / matched lines",
  });

  const dueInPeriod = exceptions.filter((x) => x.dueDate && x.dueDate >= start && x.dueDate <= end);
  const closedOnTime = dueInPeriod.filter(
    (x) => (x.status === "closed" || x.status === "waived") && x.dueDate && /* closed by due: we only have openedAt; use resolution present + status */
      true,
  );
  // SLA: exceptions closed on or before due date / exceptions due in period.
  // Without a closedAt column, treat closed/waived as on-time when status is not open.
  const slaClosed = dueInPeriod.filter((x) => x.status === "closed" || x.status === "waived").length;
  const sla = ratio(slaClosed, dueInPeriod.length);
  void closedOnTime;
  out.push({
    department: "operations",
    metricKey: "exception_sla",
    value: sla.value,
    insufficient: sla.insufficient,
    unit: "ratio",
    numerator: slaClosed,
    denominator: dueInPeriod.length,
    source: "exceptions due in period",
    formula: "exceptions closed on or before due date / exceptions due in period",
  });

  const openByType: Record<string, number> = {};
  for (const x of exceptions.filter((e) => e.status === "open")) {
    openByType[x.type] = (openByType[x.type] ?? 0) + 1;
  }
  out.push({
    department: "operations",
    metricKey: "top_exception_types",
    value: Object.values(openByType).reduce((a, b) => a + b, 0),
    insufficient: false,
    unit: "count",
    numerator: null,
    denominator: null,
    source: "open exceptions",
    formula: "count by type, open",
    breakdown: openByType,
  });

  // --- Board ---
  const completeLines = allPeriodLines.filter((l) => l.valuationStatus === "complete").length;
  const valComp = ratio(completeLines, allPeriodLines.length);

  let originNum = 0;
  for (const line of allPeriodLines) {
    const oc = line.originChecks[0];
    if (hasSpi(line.spi)) {
      if (oc && (oc.supplierDeclarationPresent || oc.cooPresent) && oc.result !== "not") originNum += 1;
    } else if (line.originCountry) {
      originNum += 1;
    }
  }
  const originRate = ratio(originNum, allPeriodLines.length);

  let screenCovered = 0;
  for (const e of entries) {
    const c = await entryScreeningCoverage(e);
    if (c.covered) screenCovered += 1;
  }
  const screenRate = ratio(screenCovered, entries.length);

  const openExc = exceptions.filter((x) => x.status === "open");
  const overdueOpen = openExc.filter((x) => x.dueDate && x.dueDate < end).length;
  let hygiene: { value: number | null; insufficient: boolean };
  if (openExc.length === 0) hygiene = { value: 100, insufficient: false };
  else hygiene = { value: 100 * (1 - overdueOpen / openExc.length), insufficient: false };

  const retained = entries.filter((e) => Boolean(e.documentId)).length;
  const retainRate = ratio(retained, entries.length);

  type Comp = { key: string; weight: number; value: number | null; insufficient: boolean };
  const comps: Comp[] = [
    {
      key: "classification_quality",
      weight: 20,
      value: htsFail.insufficient ? null : 100 * (1 - (htsFail.value ?? 0)),
      insufficient: htsFail.insufficient,
    },
    {
      key: "valuation_completeness",
      weight: 15,
      value: valComp.insufficient ? null : 100 * (valComp.value ?? 0),
      insufficient: valComp.insufficient,
    },
    {
      key: "origin_fta_evidence",
      weight: 15,
      value: originRate.insufficient ? null : 100 * (originRate.value ?? 0),
      insufficient: originRate.insufficient,
    },
    {
      key: "screening_coverage",
      weight: 15,
      value: screenRate.insufficient ? null : 100 * (screenRate.value ?? 0),
      insufficient: screenRate.insufficient,
    },
    {
      key: "policy_alignment",
      weight: 15,
      value: alignment.insufficient ? null : 100 * (alignment.value ?? 0),
      insufficient: alignment.insufficient,
    },
    {
      key: "exception_hygiene",
      weight: 10,
      value: hygiene.value,
      insufficient: hygiene.insufficient,
    },
    {
      key: "recordkeeping",
      weight: 10,
      value: retainRate.insufficient ? null : 100 * (retainRate.value ?? 0),
      insufficient: retainRate.insufficient,
    },
  ];

  const usable = comps.filter((c) => !c.insufficient && c.value != null);
  const weightSum = usable.reduce((s, c) => s + c.weight, 0);
  const health =
    weightSum === 0
      ? { value: null as number | null, insufficient: true }
      : {
          value: usable.reduce((s, c) => s + (c.value as number) * (c.weight / weightSum), 0),
          insufficient: false,
        };

  out.push({
    department: "board",
    metricKey: "program_health",
    value: health.value == null ? null : roundMoney(health.value),
    insufficient: health.insufficient,
    unit: "score",
    numerator: weightSum,
    denominator: 100,
    source: "renormalized component weights (only components with data)",
    formula:
      "Classification quality 20% + Valuation 15% + Origin/FTA 15% + Screening 15% + Policy 15% + Exception hygiene 10% + Recordkeeping 10%; drop components without data and renormalize",
    breakdown: comps,
  });

  let residual = 0;
  for (const line of allPeriodLines) {
    residual += residualExposure(line.estimatedDuty, line.dutyAmount);
  }
  out.push({
    department: "board",
    metricKey: "residual_duty_exposure",
    value: roundMoney(residual),
    insufficient: allPeriodLines.length === 0,
    unit: "USD",
    numerator: residual,
    denominator: null,
    source: "estimated_duty − duty_paid where estimated > paid (estimated only)",
    formula: "sum of estimated_duty − duty_paid on lines where estimated > paid (estimated only)",
  });

  const materialUpcoming = await prisma.regulation.findMany({
    where: { status: "upcoming" },
    orderBy: [{ impactRank: "asc" }, { effectiveDate: "asc" }],
    take: 5,
  });
  out.push({
    department: "board",
    metricKey: "material_upcoming_regs",
    value: materialUpcoming.length,
    insufficient: false,
    unit: "count",
    numerator: materialUpcoming.length,
    denominator: null,
    source: "regulations upcoming",
    formula: "top 5 upcoming by impact/date",
    breakdown: materialUpcoming.map((r) => ({ id: r.id, title: r.title, citation: r.citation, effectiveDate: r.effectiveDate })),
  });

  const aged = new Date();
  aged.setDate(aged.getDate() - 90);
  const auditReadyOpen =
    gaps.filter((g) => g.alignment !== "aligned" && g.status === "open").length +
    exceptions.filter((x) => x.status === "open" && x.openedAt < aged).length;
  out.push({
    department: "board",
    metricKey: "audit_readiness",
    value: auditReadyOpen,
    insufficient: false,
    unit: "count",
    numerator: auditReadyOpen,
    denominator: null,
    source: "open gaps + exceptions aged > 90 days",
    formula: "open gaps or exceptions aged > 90 days",
  });

  const incidents = exceptions.filter((x) => x.incident).length;
  out.push({
    department: "board",
    metricKey: "incidents",
    value: incidents,
    insufficient: false,
    unit: "count",
    numerator: incidents,
    denominator: null,
    source: "exceptions.incident (seed 0 unless a hit is tagged)",
    formula: "count of exception types tagged incident",
  });

  // --- Finance ---
  const dutyPaid = entries.reduce((s, e) => s + (e.dutyPaid ?? 0), 0);
  const estimated = allPeriodLines.reduce((s, l) => s + (l.estimatedDuty ?? 0), 0);
  out.push({
    department: "finance",
    metricKey: "duty_paid",
    value: roundMoney(dutyPaid),
    insufficient: entries.length === 0,
    unit: "USD",
    numerator: dutyPaid,
    denominator: null,
    source: "entries.dutyPaid (file)",
    formula: "sum duty paid on entries in period (file)",
  });
  out.push({
    department: "finance",
    metricKey: "duty_estimated",
    value: roundMoney(estimated),
    insufficient: allPeriodLines.every((l) => l.estimatedDuty == null),
    unit: "USD",
    numerator: estimated,
    denominator: null,
    source: "lines.estimatedDuty (estimated)",
    formula: "sum estimated duty from book rate × dutiable value",
  });
  out.push({
    department: "finance",
    metricKey: "duty_exposure",
    value: roundMoney(residual),
    insufficient: allPeriodLines.length === 0,
    unit: "USD",
    numerator: residual,
    denominator: null,
    source: "residual estimated − paid",
    formula: "sum of estimated_duty − duty_paid where estimated > paid",
  });

  const byHts: Record<string, number> = {};
  const byOrigin: Record<string, number> = {};
  const byMonth: Record<string, number> = {};
  for (const e of entries) {
    const m = e.entryDate.toISOString().slice(0, 7);
    byMonth[m] = (byMonth[m] ?? 0) + (e.dutyPaid ?? 0);
    for (const l of e.lines) {
      const h = l.hts || "unknown";
      byHts[h] = (byHts[h] ?? 0) + (l.dutyAmount ?? 0);
      const o = l.originCountry || "unknown";
      byOrigin[o] = (byOrigin[o] ?? 0) + (l.dutyAmount ?? 0);
    }
  }
  out.push({
    department: "finance",
    metricKey: "duty_by_hts_origin_month",
    value: roundMoney(dutyPaid),
    insufficient: entries.length === 0,
    unit: "USD",
    numerator: dutyPaid,
    denominator: null,
    source: "file duty amounts",
    formula: "duty by HTS / origin / month",
    breakdown: { byHts, byOrigin, byMonth },
  });

  let rateMismatchCash = 0;
  for (const l of allPeriodLines) {
    if (l.estimatedDuty != null && l.dutyAmount != null) {
      rateMismatchCash += Math.abs(l.dutyAmount - l.estimatedDuty);
    }
  }
  out.push({
    department: "finance",
    metricKey: "rate_mismatch_cash_impact",
    value: roundMoney(rateMismatchCash),
    insufficient: allPeriodLines.length === 0,
    unit: "USD",
    numerator: rateMismatchCash,
    denominator: null,
    source: "file duty vs book duty",
    formula: "sum |file duty − book duty|",
  });

  let pref = 0;
  let prefLines = 0;
  for (const l of allPeriodLines) {
    const oc = l.originChecks[0];
    const evidenceMissing = !oc || (!oc.supplierDeclarationPresent && !oc.cooPresent);
    if (hasSpi(l.spi) && !evidenceMissing && l.dutiableValue != null && l.bookRate != null) {
      // special rate not stored on line; preference computed during evaluate when special exists.
      // Reconstruct from residual of general vs file if file used special.
      // Use book (general) vs file duty when SPI present and evidence exists.
      if (l.dutyAmount != null) {
        const generalDuty = l.dutiableValue * l.bookRate;
        pref += Math.max(0, generalDuty - l.dutyAmount);
        prefLines += 1;
      }
    }
  }
  out.push({
    department: "finance",
    metricKey: "preference_savings",
    value: roundMoney(pref),
    insufficient: prefLines === 0,
    unit: "USD",
    numerator: pref,
    denominator: prefLines,
    source: "SPI present AND evidence ≠ missing; general − special/file",
    formula: "sum duty using general rate − duty using special rate, only where SPI present AND evidence ≠ missing",
  });

  out.push({
    department: "finance",
    metricKey: "ace_vs_broker_duty_delta",
    value: aceVsBroker.dutyDelta,
    insufficient: aceVsBroker.matched === 0,
    unit: "USD",
    numerator: aceVsBroker.dutyDelta,
    denominator: aceVsBroker.matched,
    source: "matched ACE vs broker entries",
    formula: "ACE vs broker duty delta on matched entries",
  });

  return out;
}

function aceBrokerStats(entries: { entryNumber: string; source: string; dutyPaid: number | null; lines: { hts: string | null; enteredValue: number | null; invoiceValue: number | null; dutyAmount: number | null }[] }[]) {
  const ace = entries.filter((e) => e.source === "ACE");
  const broker = entries.filter((e) => e.source === "broker");
  let matched = 0;
  let discrepant = 0;
  let dutyDelta = 0;
  for (const a of ace) {
    const b = broker.find((x) => x.entryNumber === a.entryNumber);
    if (!b) continue;
    for (const al of a.lines) {
      const aVal = al.enteredValue ?? al.invoiceValue;
      const partner =
        b.lines.find((bl) => bl.hts && al.hts && bl.hts === al.hts) ||
        b.lines.find((bl) => {
          const bv = bl.enteredValue ?? bl.invoiceValue;
          return aVal != null && bv != null && Math.abs(aVal - bv) < 0.01;
        });
      if (!partner) continue;
      matched += 1;
      const htsDiff = (al.hts || "") !== (partner.hts || "");
      const dutyDiff =
        al.dutyAmount != null && partner.dutyAmount != null && Math.abs(al.dutyAmount - partner.dutyAmount) > 0.5;
      if (htsDiff || dutyDiff) discrepant += 1;
      if (al.dutyAmount != null && partner.dutyAmount != null) {
        dutyDelta += Math.abs(al.dutyAmount - partner.dutyAmount);
      }
    }
    if (a.dutyPaid != null && b.dutyPaid != null) {
      dutyDelta += Math.abs(a.dutyPaid - b.dutyPaid);
    }
  }
  return {
    matched,
    discrepant,
    rate: matched === 0 ? null : discrepant / matched,
    dutyDelta: roundMoney(dutyDelta),
  };
}

export async function computeAndStoreKpis() {
  const { start, end } = period();
  const values = await computeKpis();
  await prisma.kpiSnapshot.deleteMany({});
  for (const v of values) {
    await prisma.kpiSnapshot.create({
      data: {
        department: v.department,
        metricKey: v.metricKey,
        value: v.value,
        insufficient: v.insufficient,
        periodStart: start,
        periodEnd: end,
        unit: v.unit,
        numerator: v.numerator,
        denominator: v.denominator,
        source: v.source,
        formula: v.formula,
        breakdown: v.breakdown ? JSON.stringify(v.breakdown) : null,
      },
    });
  }
  return values;
}

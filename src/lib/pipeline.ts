import { prisma } from "./prisma";
import { loadSnapshot, validateHtsCode, descriptionMatchScore, normalizeHts } from "./hts";
import { computeDuty, residualExposure } from "./duty";
import { checkValuation } from "./valuation";
import { checkOrigin } from "./origin";
import { openException } from "./exceptions";
import { entryScreeningCoverage } from "./screening";
import { writeAudit } from "./audit";
import type { ExceptionType } from "./constants";

function asJson(v: unknown): string {
  return JSON.stringify(v);
}

function docMentions(blob: string, keys: Array<string | null | undefined>): boolean {
  const hay = blob.toLowerCase();
  return keys.some((k) => Boolean(k && hay.includes(String(k).toLowerCase())));
}

async function evidenceForLine(entry: {
  id: string;
  entryNumber: string;
  supplierName: string | null;
}, line: { sku: string | null; originCountry: string | null }) {
  const docs = await prisma.document.findMany({
    where: {
      status: "accepted",
      type: { in: ["supplier_declaration", "certificate_of_origin"] },
    },
  });
  const keys = [entry.entryNumber, line.sku, entry.supplierName].filter(
    (k) => k && String(k).length >= 4,
  );
  const matched = docs.filter((d) => docMentions(`${d.filename} ${d.extractedJson ?? ""}`, keys));
  const decl = matched.filter((d) => d.type === "supplier_declaration");
  const coo = matched.filter((d) => d.type === "certificate_of_origin");
  return {
    supplierDeclarationPresent: decl.length > 0,
    cooPresent: coo.length > 0,
    evidenceDocIds: matched.map((d) => d.id),
  };
}

export async function evaluateLine(lineId: string) {
  const line = await prisma.line.findUnique({
    where: { id: lineId },
    include: { entry: true, product: true },
  });
  if (!line) return null;

  const snapshot = loadSnapshot();
  const hts = validateHtsCode(snapshot, line.hts, line.entry.entryDate, line.entry.jurisdiction);
  const valuation = checkValuation({
    invoiceValue: line.invoiceValue,
    enteredValue: line.enteredValue,
    assists: line.assists,
    packing: line.packing,
    royalties: line.royalties,
    relatedParty: line.relatedParty,
    valuationMethod: line.valuationMethod,
    valuationNotes: line.product?.valuationNotes ?? null,
  });

  const duty = computeDuty({
    invoiceValue: line.invoiceValue,
    enteredValue: line.enteredValue,
    assists: line.assists,
    packing: line.packing,
    royalties: line.royalties,
    dutyAmount: line.dutyAmount,
    dutyRateUsed: line.dutyRateUsed,
    generalRateRaw: hts.record?.generalRate ?? null,
    specialRateRaw: hts.record?.specialRate ?? null,
    spi: line.spi,
  });

  const evidence = await evidenceForLine(line.entry, line);
  const origin = checkOrigin({
    spi: line.spi,
    originCountry: line.originCountry,
    supplierDeclarationPresent: evidence.supplierDeclarationPresent,
    cooPresent: evidence.cooPresent,
  });

  let htsNotes = hts.notes;
  if (hts.record && line.description) {
    const score = descriptionMatchScore(line.description, hts.record.description);
    if (score < 0.15 && line.description.length > 4) {
      htsNotes += " Weak description match versus tariff book.";
    }
  }

  await prisma.line.update({
    where: { id: line.id },
    data: {
      hts: hts.normalized || line.hts,
      htsStatus: hts.status,
      htsNotes,
      dutiableValue: duty.dutiable.value,
      dutiableSource: duty.dutiable.source,
      bookRate: duty.bookRate,
      estimatedDuty: duty.estimatedDuty,
      dutyLabel: duty.dutiable.label,
      valuationStatus: valuation.status,
      valuationMissing: asJson(valuation.missing),
      valuationWarnings: asJson(valuation.warnings),
    },
  });

  await prisma.valuationCheck.deleteMany({ where: { lineId: line.id } });
  await prisma.valuationCheck.create({
    data: {
      lineId: line.id,
      status: valuation.status,
      missingElements: asJson(valuation.missing),
      estimatedDutiableValue: duty.dutiable.value,
    },
  });

  await prisma.originCheck.deleteMany({ where: { lineId: line.id } });
  await prisma.originCheck.create({
    data: {
      lineId: line.id,
      entryId: line.entryId,
      program: origin.program,
      claimedSpi: line.spi,
      origin: line.originCountry,
      result: origin.result,
      supplierDeclarationPresent: evidence.supplierDeclarationPresent,
      cooPresent: evidence.cooPresent,
      evidenceDocIds: asJson(evidence.evidenceDocIds),
    },
  });

  const companyId = line.entry.companyId;

  if (hts.status === "invalid" || hts.status === "replaced" || hts.status === "truncated" || hts.status === "bad_suffix") {
    await openException({
      type: "invalid_hts",
      entityType: "Line",
      entityId: line.id,
      sourceRule: `hts.validate:${hts.status}`,
      companyId,
    });
  }

  if (line.product?.htsCode && hts.normalized && normalizeHts(line.product.htsCode) !== hts.normalized) {
    await openException({
      type: "hts_divergence",
      entityType: "Line",
      entityId: line.id,
      sourceRule: "sku.hts != line.hts",
      companyId,
    });
  }

  if (duty.rateMismatch) {
    await openException({
      type: "rate_mismatch",
      entityType: "Line",
      entityId: line.id,
      sourceRule: "file_rate vs book_rate",
      companyId,
    });
  }

  if (valuation.status === "incomplete") {
    await openException({
      type: "valuation_incomplete",
      entityType: "Line",
      entityId: line.id,
      sourceRule: `missing:${valuation.missing.join(",")}`,
      companyId,
    });
  }

  for (const fail of origin.fails) {
    await openException({
      type: fail,
      entityType: "Line",
      entityId: line.id,
      sourceRule: `origin.evidence:${origin.result}`,
      companyId,
    });
  }

  if (line.qty == null || !line.uom) {
    await openException({
      type: "qty_uom_missing",
      entityType: "Line",
      entityId: line.id,
      sourceRule: "line.qty/uom required",
      companyId,
    });
  }

  void residualExposure(duty.estimatedDuty, line.dutyAmount);
  return { hts, duty, valuation, origin };
}

export async function evaluateEntry(entryId: string) {
  const entry = await prisma.entry.findUnique({
    where: { id: entryId },
    include: { lines: true, document: true },
  });
  if (!entry) return;
  for (const line of entry.lines) {
    await evaluateLine(line.id);
  }
  const coverage = await entryScreeningCoverage(entry);
  if (!coverage.covered) {
    await openException({
      type: "screening_coverage_gap",
      entityType: "Entry",
      entityId: entry.id,
      sourceRule: "IOR+supplier not screened within 30 days before entry",
      companyId: entry.companyId,
    });
  }
}

export async function evaluateAllEntries() {
  const entries = await prisma.entry.findMany({ select: { id: true } });
  for (const e of entries) await evaluateEntry(e.id);
}

export async function evaluateScreeningHits() {
  const hits = await prisma.screeningResult.findMany({
    where: { result: { in: ["hit", "potential"] } },
  });
  for (const hit of hits) {
    await openException({
      type: "screening_hit",
      entityType: "ScreeningResult",
      entityId: hit.id,
      sourceRule: `${hit.listName}:${hit.result}`,
      incident: false,
    });
  }
}

export async function evaluatePolicyGaps() {
  const gaps = await prisma.gap.findMany({
    where: { alignment: { not: "aligned" }, status: "open" },
  });
  for (const gap of gaps) {
    await openException({
      type: "policy_gap",
      entityType: "Gap",
      entityId: gap.id,
      sourceRule: `policy.alignment:${gap.alignment}`,
      owner: gap.owner ?? "Legal",
    });
  }
}

export async function runFullPipeline() {
  await evaluateAllEntries();
  await evaluateScreeningHits();
  await evaluatePolicyGaps();
}

export async function recordProductHtsChange(
  productId: string,
  oldHts: string | null,
  newHts: string | null,
  reason: string,
) {
  await writeAudit({
    entityType: "Product",
    entityId: productId,
    field: "htsCode",
    oldValue: oldHts,
    newValue: newHts,
    reason,
  });
}

export const EXCEPTION_TYPE_LIST: ExceptionType[] = [
  "invalid_hts",
  "hts_divergence",
  "rate_mismatch",
  "valuation_incomplete",
  "origin_missing",
  "fta_claim_without_evidence",
  "screening_hit",
  "screening_coverage_gap",
  "qty_uom_missing",
  "policy_gap",
  "parse_rejected",
];

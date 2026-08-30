import { createHash } from "crypto";
import fs from "fs";
import path from "path";
import { prisma } from "../prisma";
import { autoMapColumns } from "../aliases";
import { detectTypeFromName, isLowConfidence, parseBuffer, type ParsedDocument } from "./parse";
import { evaluateEntry, evaluateLine, evaluatePolicyGaps, evaluateScreeningHits, recordProductHtsChange } from "../pipeline";
import { extractClauses, extractControls, bestAlignment } from "../policy";
import { loadSnapshot, normalizeHts } from "../hts";
import { openException } from "../exceptions";
import { writeAudit } from "../audit";
import { RETENTION_YEARS, type DocumentType } from "../constants";
import { computeAndStoreKpis } from "../kpis";

function uploadsDir() {
  const dir = path.join(process.cwd(), "data", "uploads");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function parseNumber(v: string | undefined): number | null {
  if (v == null || v === "") return null;
  const n = Number(String(v).replace(/[$,]/g, "").replace(/%/, ""));
  return Number.isFinite(n) ? n : null;
}

function parseDate(v: string | undefined): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function yn(v: string | undefined): string | null {
  if (!v) return null;
  if (/^(y|yes|true|1)$/i.test(v.trim())) return "Y";
  if (/^(n|no|false|0)$/i.test(v.trim())) return "N";
  return v.trim();
}

function flag(v: string | undefined): boolean {
  if (!v) return false;
  return /y|yes|true|1|x|ad|cvd|301|232/i.test(v);
}

export function applyMapping(row: Record<string, string>, mapping: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [canonical, col] of Object.entries(mapping)) {
    if (row[col] != null) out[canonical] = row[col];
  }
  return out;
}

async function defaultCompanySiteBroker() {
  const company = await prisma.company.findFirst();
  const site = await prisma.site.findFirst();
  const broker = await prisma.broker.findFirst();
  if (!company) throw new Error("No company seeded. Run npm run db:setup.");
  return { company, site, broker };
}

async function resolveBroker(name?: string | null) {
  if (!name) return (await prisma.broker.findFirst()) ?? null;
  const existing = await prisma.broker.findFirst({
    where: { OR: [{ name: { contains: name } }, { filerCode: name }] },
  });
  return existing;
}

async function resolveSite(name?: string | null, companyId?: string) {
  if (name) {
    const s = await prisma.site.findFirst({ where: { name: { contains: name } } });
    if (s) return s;
  }
  return prisma.site.findFirst({ where: companyId ? { companyId } : undefined });
}

export async function persistUpload(input: {
  buffer: Buffer;
  filename: string;
  mimeType?: string | null;
  source: "upload" | "url";
  sourceUrl?: string | null;
  typeOverride?: string | null;
  brokerId?: string | null;
}): Promise<{ documentId: string; parsed: ParsedDocument; lowConfidence: boolean; suggestedType: string }> {
  const hash = createHash("sha256").update(input.buffer).digest("hex");
  const { suggested } = detectTypeFromName(input.filename, input.mimeType);
  const type = (input.typeOverride as DocumentType) || suggested;
  const parsed = await parseBuffer(input.buffer, input.filename, input.mimeType);
  const dest = path.join(uploadsDir(), `${hash}${path.extname(input.filename)}`);
  fs.writeFileSync(dest, input.buffer);

  const headers = parsed.tables[0]?.headers ?? [];
  const auto = autoMapColumns(headers);

  let mapping = auto;
  if (input.brokerId) {
    const saved = await prisma.columnMap.findUnique({
      where: { brokerId_fileType: { brokerId: input.brokerId, fileType: type } },
    });
    if (saved) mapping = JSON.parse(saved.mapping) as Record<string, string>;
  }

  const retainedUntil = new Date();
  retainedUntil.setFullYear(retainedUntil.getFullYear() + RETENTION_YEARS);

  const doc = await prisma.document.create({
    data: {
      type,
      source: input.source,
      sourceUrl: input.sourceUrl ?? null,
      brokerId: input.brokerId ?? null,
      filename: input.filename,
      mimeType: input.mimeType ?? null,
      storagePath: dest,
      hash,
      retainedUntil,
      parseWarnings: JSON.stringify(parsed.warnings),
      extractedJson: JSON.stringify({
        headings: parsed.headings,
        keyValues: parsed.keyValues,
        tables: parsed.tables.map((t) => ({
          headers: t.headers,
          rowCount: t.rows.length,
          preview: t.rows.slice(0, 8),
        })),
        textPreview: parsed.text.slice(0, 4000),
      }),
      confidence: parsed.confidence,
      columnMapping: JSON.stringify(mapping),
      status: "pending",
    },
  });

  await writeAudit({
    entityType: "Document",
    entityId: doc.id,
    field: "status",
    newValue: "pending",
    reason: `Ingested ${input.filename}`,
    documentId: doc.id,
  });

  const low = isLowConfidence(parsed) && parsed.kind === "text";
  return { documentId: doc.id, parsed, lowConfidence: low, suggestedType: type };
}

export async function saveColumnMap(documentId: string, mapping: Record<string, string>, brokerId?: string | null) {
  const doc = await prisma.document.update({
    where: { id: documentId },
    data: { columnMapping: JSON.stringify(mapping) },
  });
  if (brokerId || doc.brokerId) {
    const bid = brokerId || doc.brokerId!;
    await prisma.columnMap.upsert({
      where: { brokerId_fileType: { brokerId: bid, fileType: doc.type } },
      create: { brokerId: bid, fileType: doc.type, mapping: JSON.stringify(mapping) },
      update: { mapping: JSON.stringify(mapping) },
    });
  }
  return doc;
}

function parseScreenDate(v: string | undefined): Date {
  return parseDate(v) ?? new Date();
}

export async function acceptDocument(documentId: string, actor = "local user") {
  const doc = await prisma.document.findUnique({ where: { id: documentId } });
  if (!doc) throw new Error("Document not found.");
  if (doc.status === "rejected") throw new Error("Rejected documents cannot be accepted.");

  const parsed = await parseBuffer(fs.readFileSync(doc.storagePath), doc.filename, doc.mimeType);
  if (isLowConfidence(parsed) && parsed.kind === "text" && doc.status !== "pending") {
    // already handled
  }
  // Low-confidence text extracts cannot auto-post; accept() is the human gate.
  const mapping = (doc.columnMapping ? JSON.parse(doc.columnMapping) : autoMapColumns(parsed.tables[0]?.headers ?? [])) as Record<string, string>;

  if (doc.type === "screening_results") {
    await postScreening(doc.id, parsed, mapping, doc.filename);
  } else if (doc.type === "policy") {
    await postPolicy(doc.id, parsed);
  } else if (doc.type === "control_plan") {
    await postControlPlan(doc.id, parsed);
  } else if (doc.type === "tariff_hts") {
    await postTariff(parsed);
  } else if (doc.type === "regulatory_notice") {
    await postRegulation(parsed, doc.filename);
  } else if (doc.type === "supplier_declaration" || doc.type === "certificate_of_origin") {
    // retained as evidence; pipeline reads accepted docs
  } else if (doc.filename.toLowerCase().includes("product")) {
    await postProducts(parsed, mapping, actor);
  } else {
    await postEntries(doc, parsed, mapping);
  }

  const updated = await prisma.document.update({
    where: { id: documentId },
    data: { status: "accepted", acceptedBy: actor, acceptedAt: new Date() },
  });
  await writeAudit({
    entityType: "Document",
    entityId: documentId,
    field: "status",
    oldValue: doc.status,
    newValue: "accepted",
    reason: "Human accept",
    documentId,
    actor,
  });

  await evaluateScreeningHits();
  await evaluatePolicyGaps();
  await computeAndStoreKpis();
  return updated;
}

export async function rejectDocument(documentId: string, reason: string) {
  if (!reason.trim()) throw new Error("Reject reason required.");
  const doc = await prisma.document.update({
    where: { id: documentId },
    data: { status: "rejected" },
  });
  await openException({
    type: "parse_rejected",
    entityType: "Document",
    entityId: documentId,
    sourceRule: reason,
  });
  await writeAudit({
    entityType: "Document",
    entityId: documentId,
    field: "status",
    oldValue: "pending",
    newValue: "rejected",
    reason,
    documentId,
  });
  return doc;
}

async function postProducts(parsed: ParsedDocument, mapping: Record<string, string>, actor: string) {
  const rows = parsed.tables[0]?.rows ?? [];
  for (const raw of rows) {
    const row = applyMapping(raw, mapping);
    const sku = row.sku || raw.sku || raw.SKU || raw["Part Number"];
    if (!sku) continue;
    const existing = await prisma.product.findUnique({ where: { sku } });
    const hts = normalizeHts(row.hts || raw.hts || raw.HTS || raw.HTSUS || "") || null;
    const data = {
      sku,
      description: row.description || raw.description || raw.Description || sku,
      jurisdiction: raw.jurisdiction || raw.Jurisdiction || "US",
      htsCode: hts,
      tariffEdition: raw.tariff_edition || raw.edition || "2026",
      tariffEffectiveDate: parseDate(raw.effective_date) ?? new Date("2026-01-01"),
      originCountry: row.originCountry || raw.origin || raw.origin_country || null,
      eccn: row.eccn || raw.eccn || raw.ECCN || null,
      preferencePrograms: raw.preference_programs || raw.programs || null,
      valuationNotes: raw.valuation_notes || null,
      lastReviewedBy: actor,
      lastReviewedAt: new Date(),
    };
    if (existing) {
      if (existing.htsCode !== data.htsCode) {
        await recordProductHtsChange(existing.id, existing.htsCode, data.htsCode, "Product spreadsheet import");
      }
      await prisma.product.update({ where: { id: existing.id }, data });
    } else {
      const created = await prisma.product.create({ data });
      if (data.htsCode) {
        await recordProductHtsChange(created.id, null, data.htsCode, "Product spreadsheet import");
      }
    }
  }
}

async function postEntries(
  doc: { id: string; type: string; filename: string; brokerId: string | null },
  parsed: ParsedDocument,
  mapping: Record<string, string>,
) {
  const { company } = await defaultCompanySiteBroker();
  const rows = parsed.tables[0]?.rows ?? [];
  const source = doc.type === "ace_extract" || /ace/i.test(doc.filename) ? "ACE" : "broker";
  const grouped = new Map<string, Record<string, string>[]>();

  for (const raw of rows) {
    const row = { ...raw, ...applyMapping(raw, mapping) };
    const entryNumber = (row.entryNumber || "").replace(/\s+/g, "");
    if (!entryNumber) continue;
    const list = grouped.get(entryNumber) ?? [];
    list.push(row);
    grouped.set(entryNumber, list);
  }

  for (const [entryNumber, lineRows] of grouped) {
    const first = lineRows[0];
    const entryDate = parseDate(first.entryDate) ?? new Date();
    const broker = await resolveBroker(first.broker);
    const site = await resolveSite(first.site, company.id);
    const retainedUntil = new Date(entryDate);
    retainedUntil.setFullYear(retainedUntil.getFullYear() + RETENTION_YEARS);
    await prisma.document.update({ where: { id: doc.id }, data: { retainedUntil } });

    const dutyPaid = lineRows.reduce((s, r) => s + (parseNumber(r.dutyAmount) ?? 0), 0);
    const entry = await prisma.entry.upsert({
      where: { entryNumber_source: { entryNumber, source } },
      create: {
        jurisdiction: "US",
        companyId: company.id,
        siteId: site?.id,
        brokerId: broker?.id ?? doc.brokerId,
        documentId: doc.id,
        entryNumber,
        ior: first.ior || company.iorNumber,
        entryDate,
        port: first.port || null,
        mode: first.mode || null,
        originCountry: first.originCountry || null,
        exportCountry: first.exportCountry || null,
        currency: first.currency || "USD",
        dutyPaid: dutyPaid || parseNumber(first.dutyAmount),
        mpf: parseNumber(first.mpf),
        hmf: parseNumber(first.hmf),
        source,
        supplierName: first.supplier || null,
      },
      update: {
        documentId: doc.id,
        ior: first.ior || company.iorNumber,
        entryDate,
        port: first.port || undefined,
        originCountry: first.originCountry || undefined,
        dutyPaid: dutyPaid || parseNumber(first.dutyAmount),
        supplierName: first.supplier || undefined,
        brokerId: broker?.id ?? doc.brokerId ?? undefined,
        siteId: site?.id,
      },
    });

    await prisma.line.deleteMany({ where: { entryId: entry.id } });
    for (const row of lineRows) {
      const sku = row.sku || null;
      const product = sku ? await prisma.product.findUnique({ where: { sku } }) : null;
      const hts = normalizeHts(row.hts) || product?.htsCode || null;
      const created = await prisma.line.create({
        data: {
          entryId: entry.id,
          productId: product?.id,
          sku,
          hts,
          description: row.description || product?.description || null,
          qty: parseNumber(row.qty),
          uom: row.uom || null,
          invoiceValue: parseNumber(row.invoiceValue),
          enteredValue: parseNumber(row.enteredValue),
          assists: parseNumber(row.assists),
          packing: parseNumber(row.packing),
          royalties: parseNumber(row.royalties),
          relatedParty: yn(row.relatedParty),
          firstSale: yn(row.firstSale),
          valuationMethod: row.valuationMethod || null,
          dutyRateUsed: parseNumber(row.dutyRateUsed) != null ? (parseNumber(row.dutyRateUsed)! > 1 ? parseNumber(row.dutyRateUsed)! / 100 : parseNumber(row.dutyRateUsed)) : null,
          dutyAmount: parseNumber(row.dutyAmount),
          spi: row.spi || null,
          originCountry: row.originCountry || product?.originCountry || null,
          adFlag: flag(row.ad),
          cvdFlag: flag(row.cvd),
          flag301: flag(row.s301),
          flag232: flag(row.s232),
          eccn: row.eccn || product?.eccn || null,
        },
      });
      await evaluateLine(created.id);
    }
    await evaluateEntry(entry.id);
  }
}

async function postScreening(
  documentId: string,
  parsed: ParsedDocument,
  mapping: Record<string, string>,
  filename: string,
) {
  const rows = parsed.tables[0]?.rows ?? [];
  for (const raw of rows) {
    const row = { ...raw, ...applyMapping(raw, mapping) };
    const party = row.party || raw.party || raw.Party || raw.Name;
    if (!party) continue;
    await prisma.screeningResult.create({
      data: {
        documentId,
        party,
        role: (row.role || raw.role || raw.Role || "supplier").toString(),
        listName: row.screeningList || raw.list || raw.list_name || raw["List Name"] || "unspecified",
        result: String(row.matchStatus || raw.result || raw.Result || "clear").toLowerCase(),
        screenedAt: parseScreenDate(row.screenedAt || raw.screened_at || raw.date),
        sourceFile: filename,
      },
    });
  }
}

async function postPolicy(documentId: string, parsed: ParsedDocument) {
  const company = await prisma.company.findFirst();
  if (!company) return;
  const clauses = extractClauses(parsed.text);
  const title = parsed.headings[0] || "Imported policy";
  const policy = await prisma.policy.create({
    data: {
      companyId: company.id,
      title,
      owner: "Legal",
      effectiveDate: new Date(),
      documentId,
      clauses: {
        create: clauses.map((c) => ({
          number: c.number,
          text: c.text,
          requiresControl: c.requiresControl,
        })),
      },
    },
  });
  void policy;
}

async function postControlPlan(documentId: string, parsed: ParsedDocument) {
  const company = await prisma.company.findFirst();
  const site = await prisma.site.findFirst();
  if (!company) return;
  const controls = extractControls(parsed.text);
  const plan = await prisma.controlPlan.create({
    data: {
      companyId: company.id,
      siteId: site?.id,
      country: site?.country ?? "US",
      owner: "Operations",
      title: parsed.headings[0] || "Imported control plan",
      effectiveDate: new Date(),
      documentId,
      controls: {
        create: controls.map((c) => ({ title: c.title, text: c.text })),
      },
    },
    include: { controls: true },
  });

  const policies = await prisma.policy.findMany({ include: { clauses: true } });
  for (const policy of policies) {
    for (const clause of policy.clauses.filter((c) => c.requiresControl)) {
      const { alignment, controlIndex } = bestAlignment(clause.text, plan.controls);
      if (controlIndex != null && alignment !== "missing") {
        await prisma.controlMapping.create({
          data: {
            clauseId: clause.id,
            controlId: plan.controls[controlIndex].id,
            alignment,
          },
        });
      }
      if (alignment !== "aligned") {
        await prisma.gap.create({
          data: {
            clauseId: clause.id,
            controlPlanId: plan.id,
            alignment,
            severity: alignment === "missing" ? "high" : "medium",
            owner: "Legal",
            dueDate: new Date(Date.now() + 21 * 86400000),
            title: `Gap: ${clause.number} vs ${plan.title}`,
            detail: clause.text,
          },
        });
      }
    }
  }
}

async function postTariff(parsed: ParsedDocument) {
  const rows = parsed.tables[0]?.rows ?? [];
  const snapshot = loadSnapshot();
  void snapshot;
  for (const row of rows) {
    const code = normalizeHts(row.hts || row.code || row.HTS || "");
    if (!code) continue;
    await prisma.htsRecord.upsert({
      where: {
        jurisdiction_code_edition: {
          jurisdiction: row.jurisdiction || "US",
          code,
          edition: row.edition || "2026",
        },
      },
      create: {
        jurisdiction: row.jurisdiction || "US",
        code,
        edition: row.edition || "2026",
        effectiveDate: parseDate(row.effective_date) ?? new Date("2026-01-01"),
        description: row.description || "",
        generalRate: row.general || row.general_rate || "Free",
        specialRate: row.special || null,
        otherRate: row.other || null,
        chapterNotes: row.notes || null,
        status: row.status || "valid",
        lastVerifiedAt: new Date(),
      },
      update: {
        description: row.description || undefined,
        generalRate: row.general || row.general_rate || undefined,
        lastVerifiedAt: new Date(),
      },
    });
  }
}

async function postRegulation(parsed: ParsedDocument, filename: string) {
  const title = parsed.headings[0] || parsed.keyValues.Title || filename;
  const citation = parsed.keyValues.Citation || parsed.keyValues.citation || filename;
  await prisma.regulation.create({
    data: {
      jurisdiction: parsed.keyValues.Jurisdiction || "US",
      citation,
      title,
      status: /upcoming|proposed|pending/i.test(parsed.text) ? "upcoming" : "active",
      effectiveDate: parseDate(parsed.keyValues["Effective date"] || parsed.keyValues.effective) ?? null,
      sourceUrl: parsed.keyValues.URL || null,
      impactNotes: parsed.text.slice(0, 500),
    },
  });
}

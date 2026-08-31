import "dotenv/config";
import fs from "fs";
import path from "path";
import { prisma } from "../src/lib/prisma";
import { loadSnapshot } from "../src/lib/hts";
import { seedAliasRows } from "../src/lib/aliases";
import { acceptDocument, persistUpload } from "../src/lib/ingest/post";
import { computeAndStoreKpis } from "../src/lib/kpis";
import { runFullPipeline } from "../src/lib/pipeline";

const samples = path.join(process.cwd(), "samples");

async function ingestFile(
  filename: string,
  typeOverride?: string,
  brokerId?: string | null,
) {
  const filePath = path.join(samples, filename);
  const buffer = fs.readFileSync(filePath);
  const mime =
    filename.endsWith(".csv")
      ? "text/csv"
      : filename.endsWith(".pdf")
        ? "application/pdf"
        : filename.endsWith(".txt")
          ? "text/plain"
          : "application/octet-stream";
  const { documentId, lowConfidence } = await persistUpload({
    buffer,
    filename,
    mimeType: mime,
    source: "upload",
    typeOverride: typeOverride ?? null,
    brokerId: brokerId ?? null,
  });
  if (lowConfidence) {
    console.log(`  left pending (low confidence): ${filename} -> ${documentId}`);
    return documentId;
  }
  await acceptDocument(documentId, "seed");
  console.log(`  accepted: ${filename} -> ${documentId}`);
  return documentId;
}

async function main() {
  await prisma.jurisdiction.createMany({
    data: [
      { id: "US", name: "United States", schemaReady: true, dataSeeded: true, notes: "HTS/ACE seeded." },
      { id: "EU", name: "European Union", schemaReady: true, dataSeeded: false, notes: "Empty TARIC — schema only." },
      { id: "UK", name: "United Kingdom", schemaReady: true, dataSeeded: false, notes: "Empty UKGT — schema only." },
      { id: "CA", name: "Canada", schemaReady: true, dataSeeded: false, notes: "Empty customs tariff — schema only." },
    ],
  });

  for (const row of seedAliasRows()) {
    await prisma.alias.upsert({
      where: { alias: row.alias },
      create: row,
      update: { canonical: row.canonical },
    });
  }

  const snapshot = loadSnapshot();
  for (const r of snapshot) {
    await prisma.htsRecord.upsert({
      where: {
        jurisdiction_code_edition: {
          jurisdiction: r.jurisdiction,
          code: r.code,
          edition: r.edition,
        },
      },
      create: {
        jurisdiction: r.jurisdiction,
        code: r.code,
        edition: r.edition,
        effectiveDate: new Date(r.effectiveDate),
        endDate: r.endDate ? new Date(r.endDate) : null,
        description: r.description,
        generalRate: r.generalRate,
        specialRate: r.specialRate ?? null,
        otherRate: r.otherRate ?? null,
        chapterNotes: r.chapterNotes ?? null,
        status: r.status,
        replacedBy: r.replacedBy ?? null,
        lastVerifiedAt: new Date("2026-01-15"),
      },
      update: {},
    });
  }

  const company = await prisma.company.create({
    data: {
      name: "Meridian Industrial Goods",
      legalName: "Meridian Industrial Goods, Inc.",
      iorNumber: "98-123456700",
      jurisdiction: "US",
    },
  });

  const [la, newark] = await Promise.all([
    prisma.site.create({
      data: { companyId: company.id, name: "Los Angeles DC", country: "US", city: "Los Angeles" },
    }),
    prisma.site.create({
      data: { companyId: company.id, name: "Newark Fulfillment", country: "US", city: "Newark" },
    }),
  ]);
  void la;
  void newark;

  const pacific = await prisma.broker.create({
    data: { name: "Pacific Customs Brokers", filerCode: "P12", country: "US" },
  });
  const atlantic = await prisma.broker.create({
    data: { name: "Atlantic Trade Services", filerCode: "A88", country: "US" },
  });

  const regs: Array<{
    citation: string;
    title: string;
    status: "active" | "upcoming" | "repealed";
    effectiveDate: string;
    sourceUrl: string;
    chapters: string[];
    programs: string[];
    impactNotes: string;
    impactRank: number;
  }> = [
    {
      citation: "19 U.S.C. § 1484 / 19 CFR 141",
      title: "Entry of merchandise (ACE / HTS classification)",
      status: "active",
      effectiveDate: "1994-01-01",
      sourceUrl: "https://www.ecfr.gov/current/title-19/chapter-I/part-141",
      chapters: ["all"],
      programs: ["ACE", "HTS"],
      impactNotes: "Importer of record is responsible for correct classification, value, and rate.",
      impactRank: 1,
    },
    {
      citation: "19 CFR 152",
      title: "Classification and appraisement of merchandise",
      status: "active",
      effectiveDate: "1980-01-01",
      sourceUrl: "https://www.ecfr.gov/current/title-19/chapter-I/part-152",
      chapters: ["all"],
      programs: ["valuation"],
      impactNotes: "Transaction value plus assists, packing, royalties when dutiable.",
      impactRank: 2,
    },
    {
      citation: "19 U.S.C. § 2411 § 301",
      title: "Section 301 China-origin additional duties",
      status: "active",
      effectiveDate: "2018-07-06",
      sourceUrl: "https://ustr.gov/issue-areas/enforcement/section-301-investigations",
      chapters: ["39", "61", "62", "73", "85"],
      programs: ["301"],
      impactNotes: "Lists rotate. Flag China-origin lines in impacted chapters.",
      impactRank: 2,
    },
    {
      citation: "19 U.S.C. § 1862 § 232",
      title: "Section 232 steel and aluminum",
      status: "active",
      effectiveDate: "2018-03-23",
      sourceUrl: "https://www.cbp.gov/trade/programs-administration/trade-remedies/232-tariffs-aluminum-and-steel",
      chapters: ["73", "76"],
      programs: ["232"],
      impactNotes: "Steel articles may carry additional 232 duties not in the general HTS rate.",
      impactRank: 3,
    },
    {
      citation: "19 CFR 351",
      title: "AD/CVD procedures (highlights)",
      status: "active",
      effectiveDate: "1997-01-01",
      sourceUrl: "https://www.ecfr.gov/current/title-19/chapter-III/part-351",
      chapters: ["73", "39"],
      programs: ["AD", "CVD"],
      impactNotes: "Orders are case-specific. Ingest broker/ACE flags; do not invent margins.",
      impactRank: 3,
    },
    {
      citation: "15 CFR 30",
      title: "Foreign Trade Regulations / AES (export catalog only)",
      status: "active",
      effectiveDate: "2008-06-02",
      sourceUrl: "https://www.ecfr.gov/current/title-15/subtitle-B/chapter-I/part-30",
      chapters: [],
      programs: ["AES", "FTR"],
      impactNotes: "Export filing is Phase 2. Cataloged so program owners see the obligation.",
      impactRank: 6,
    },
    {
      citation: "15 CFR 730–774 / 22 CFR 120–130",
      title: "EAR / ITAR high-level export controls",
      status: "active",
      effectiveDate: "1979-01-01",
      sourceUrl: "https://www.ecfr.gov/current/title-15/subtitle-B/chapter-VII/subchapter-C",
      chapters: ["84", "85"],
      programs: ["EAR", "ITAR"],
      impactNotes: "ECCN lives on the SKU. No license determination engine in v1.",
      impactRank: 4,
    },
    {
      citation: "19 U.S.C. § 4681 / UFLPA",
      title: "Uyghur Forced Labor Prevention Act",
      status: "active",
      effectiveDate: "2022-06-21",
      sourceUrl: "https://www.dhs.gov/uflpa",
      chapters: ["61", "62", "64"],
      programs: ["UFLPA"],
      impactNotes: "China-origin apparel and cotton are high-sensitivity for withhold release.",
      impactRank: 1,
    },
    {
      citation: "19 CFR 12 / PGA flags",
      title: "Partner Government Agency data flags",
      status: "active",
      effectiveDate: "2016-01-01",
      sourceUrl: "https://www.cbp.gov/trade/automated/partner-government-agency",
      chapters: ["95", "64", "85"],
      programs: ["PGA", "FDA", "CPSC"],
      impactNotes: "PGA holds are Phase 2. Catalog only.",
      impactRank: 5,
    },
    {
      citation: "HTS 2027 proposed statistical revisions",
      title: "Proposed HTS statistical suffix revisions (electronics)",
      status: "upcoming",
      effectiveDate: "2027-01-01",
      sourceUrl: "https://hts.usitc.gov/",
      chapters: ["85"],
      programs: ["HTS"],
      impactNotes: "Review SKU MIG-PHN-900 and MIG-ELC-810 before the 2027 edition.",
      impactRank: 2,
    },
    {
      citation: "19 CFR 10 proposed USMCA documentation update",
      title: "Proposed tightening of USMCA origin documentation",
      status: "upcoming",
      effectiveDate: "2026-11-15",
      sourceUrl: "https://www.cbp.gov/",
      chapters: ["39", "85"],
      programs: ["S", "USMCA"],
      impactNotes: "COO / certification content expected to expand. Affects MX-origin plastics and wire.",
      impactRank: 1,
    },
  ];

  for (const r of regs) {
    await prisma.regulation.create({
      data: {
        jurisdiction: "US",
        citation: r.citation,
        title: r.title,
        status: r.status,
        effectiveDate: new Date(r.effectiveDate),
        sourceUrl: r.sourceUrl,
        relatedHtsChapters: JSON.stringify(r.chapters),
        relatedPrograms: JSON.stringify(r.programs),
        impactNotes: r.impactNotes,
        impactRank: r.impactRank,
      },
    });
  }

  console.log("Ingesting samples…");
  await ingestFile("products.csv", "other", pacific.id);
  await ingestFile("policy.txt", "policy");
  await ingestFile("control_plan.txt", "control_plan");
  await ingestFile("screening.csv", "screening_results");
  await ingestFile("coo_pacific_plastics.txt", "certificate_of_origin");
  await ingestFile("ace_entries.csv", "ace_extract", pacific.id);
  await ingestFile("broker_entries.csv", "broker_report", pacific.id);
  await ingestFile("low_confidence.pdf", "other");

  await runFullPipeline();
  await computeAndStoreKpis();

  const counts = {
    companies: await prisma.company.count(),
    sites: await prisma.site.count(),
    brokers: await prisma.broker.count(),
    products: await prisma.product.count(),
    entries: await prisma.entry.count(),
    lines: await prisma.line.count(),
    exceptions: await prisma.exception.count(),
    regulations: await prisma.regulation.count(),
    kpis: await prisma.kpiSnapshot.count(),
    documents: await prisma.document.count(),
    gaps: await prisma.gap.count(),
  };
  console.log("Seed complete", counts);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

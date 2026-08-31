export const ALIAS_DICTIONARY: Record<string, string[]> = {
  hts: [
    "hts",
    "htsus",
    "tariff",
    "classification",
    "hts number",
    "htsno",
    "hts_code",
    "tariff code",
    "harmonized",
  ],
  description: ["description", "product description", "goods", "article", "line description"],
  dutyAmount: ["duty", "duty paid", "duty amount", "duty_amt", "estimated duty"],
  enteredValue: ["entered value", "entered_value", "customs value", "dutiable value"],
  invoiceValue: ["invoice value", "invoice_value", "invoice", "commercial value"],
  assists: ["assists", "assist"],
  packing: ["packing", "packing cost", "packing_cost"],
  royalties: ["royalties", "royalty", "license fee"],
  relatedParty: ["related party", "related_party", "related"],
  firstSale: ["first sale", "first_sale"],
  spi: ["spi", "special program", "preference", "fta", "program code"],
  originCountry: ["country of origin", "co", "coo", "origin", "c/o", "origin country"],
  mid: ["mid", "manufacturer id", "manufacturer identification"],
  entryNumber: ["entry number", "entry no", "entry_no", "entry #", "entry"],
  entryType: ["entry type", "type"],
  port: ["port", "port of entry", "port code"],
  ior: ["importer", "ior", "importer of record", "importer number"],
  broker: ["broker", "customs broker", "filer"],
  mpf: ["mpf", "merchandise processing fee"],
  hmf: ["hmf", "harbor maintenance fee"],
  ad: ["ad", "antidumping", "anti-dumping"],
  cvd: ["cvd", "countervailing"],
  s301: ["301", "section 301"],
  s232: ["232", "section 232"],
  eccn: ["eccn", "export control"],
  license: ["license", "export license", "license number"],
  qty: ["qty", "quantity", "qty shipped"],
  uom: ["uom", "unit", "unit of measure"],
  sku: ["sku", "part number", "part_number", "item", "item number", "product sku"],
  screeningList: ["screening list", "list name", "list", "denied party list"],
  matchStatus: ["match status", "result", "screening result", "status"],
  entryDate: ["entry date", "date", "entry_date", "import date"],
  supplier: ["supplier", "vendor", "manufacturer", "shipper"],
  site: ["site", "location", "warehouse"],
  valuationMethod: ["valuation method", "method", "valuation notes", "appraisement"],
  dutyRateUsed: ["duty rate", "rate used", "file rate", "rate"],
  exportCountry: ["export country", "country of export", "export"],
  currency: ["currency", "curr"],
  party: ["party", "name", "entity", "screened party"],
  role: ["role", "party role"],
  screenedAt: ["screened at", "screen date", "screened_at", "date screened"],
};

export function normalizeHeader(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[_./\\#-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function canonicalFieldForHeader(header: string): string | null {
  const n = normalizeHeader(header);
  for (const [canonical, aliases] of Object.entries(ALIAS_DICTIONARY)) {
    if (aliases.some((a) => normalizeHeader(a) === n)) return canonical;
  }
  for (const [canonical, aliases] of Object.entries(ALIAS_DICTIONARY)) {
    if (aliases.some((a) => n.includes(normalizeHeader(a)) || normalizeHeader(a).includes(n))) {
      return canonical;
    }
  }
  return null;
}

export function autoMapColumns(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const header of headers) {
    const canonical = canonicalFieldForHeader(header);
    if (canonical && !mapping[canonical]) {
      mapping[canonical] = header;
    }
  }
  return mapping;
}

export function seedAliasRows(): { canonical: string; alias: string }[] {
  const rows: { canonical: string; alias: string }[] = [];
  for (const [canonical, aliases] of Object.entries(ALIAS_DICTIONARY)) {
    for (const alias of aliases) {
      rows.push({ canonical, alias: normalizeHeader(alias) });
    }
  }
  return rows;
}

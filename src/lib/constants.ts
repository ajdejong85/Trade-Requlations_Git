export const ACTOR = "local user";

export const DOCUMENT_TYPES = [
  "ace_extract",
  "broker_report",
  "commercial_invoice",
  "packing_list",
  "tariff_hts",
  "policy",
  "control_plan",
  "regulatory_notice",
  "screening_results",
  "supplier_declaration",
  "certificate_of_origin",
  "other",
] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  ace_extract: "ACE extract / 7501-like",
  broker_report: "Broker report",
  commercial_invoice: "Commercial invoice",
  packing_list: "Packing list",
  tariff_hts: "Tariff / HTS",
  policy: "Policy",
  control_plan: "Local control plan",
  regulatory_notice: "Regulatory notice",
  screening_results: "Screening results",
  supplier_declaration: "Supplier declaration",
  certificate_of_origin: "Certificate of origin",
  other: "Other",
};

export const EXCEPTION_TYPES = [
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
] as const;

export type ExceptionType = (typeof EXCEPTION_TYPES)[number];

export const EXCEPTION_OWNERS: Record<ExceptionType, string> = {
  invalid_hts: "Classification",
  hts_divergence: "Classification",
  rate_mismatch: "Finance",
  valuation_incomplete: "Operations",
  origin_missing: "Operations",
  fta_claim_without_evidence: "Operations",
  screening_hit: "Legal",
  screening_coverage_gap: "Legal",
  qty_uom_missing: "Operations",
  policy_gap: "Legal",
  parse_rejected: "Operations",
};

export const EXCEPTION_SEVERITY: Record<ExceptionType, "critical" | "high" | "medium" | "low"> = {
  invalid_hts: "high",
  hts_divergence: "high",
  rate_mismatch: "medium",
  valuation_incomplete: "high",
  origin_missing: "high",
  fta_claim_without_evidence: "high",
  screening_hit: "critical",
  screening_coverage_gap: "medium",
  qty_uom_missing: "medium",
  policy_gap: "high",
  parse_rejected: "medium",
};

export const LINE_CANONICAL_FIELDS = [
  "entryNumber",
  "entryDate",
  "ior",
  "port",
  "mode",
  "hts",
  "description",
  "sku",
  "qty",
  "uom",
  "invoiceValue",
  "enteredValue",
  "assists",
  "packing",
  "royalties",
  "relatedParty",
  "firstSale",
  "valuationMethod",
  "dutyAmount",
  "dutyRateUsed",
  "spi",
  "originCountry",
  "exportCountry",
  "mpf",
  "hmf",
  "ad",
  "cvd",
  "s301",
  "s232",
  "site",
  "supplier",
  "broker",
  "mid",
  "eccn",
  "currency",
  "license",
] as const;

export const LOW_CONFIDENCE_THRESHOLD = 0.55;

export const RETENTION_YEARS = 5;

export const SCREENING_WINDOW_DAYS = 30;

export const KPI_PERIOD_DAYS = 90;

export const UPCOMING_REG_DAYS = 180;

export const DISCLAIMER =
  "TradeComply is a program management tool. It is not legal advice and is not a substitute for a licensed customs broker.";

export const NAV_ITEMS = [
  { href: "/ingest", label: "Ingest" },
  { href: "/products", label: "Products" },
  { href: "/entries", label: "Entries" },
  { href: "/duty", label: "Duty exposure" },
  { href: "/hts", label: "HTS" },
  { href: "/origin", label: "Origin & FTA" },
  { href: "/screening", label: "Screening" },
  { href: "/exceptions", label: "Exceptions" },
  { href: "/policies", label: "Policies & controls" },
  { href: "/regulations", label: "Regulations" },
  { href: "/kpis", label: "KPIs" },
  { href: "/audit", label: "Audit" },
] as const;

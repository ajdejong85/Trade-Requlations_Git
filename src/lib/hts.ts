import fs from "fs";
import path from "path";

export type HtsStatus = "valid" | "invalid" | "replaced" | "truncated" | "bad_suffix" | "unknown_edition";

export type SnapshotRecord = {
  jurisdiction: string;
  code: string;
  edition: string;
  effectiveDate: string;
  endDate?: string | null;
  description: string;
  generalRate: string;
  specialRate?: string | null;
  otherRate?: string | null;
  chapterNotes?: string | null;
  status: "valid" | "invalid" | "replaced";
  replacedBy?: string | null;
};

export function normalizeHts(code: string | null | undefined): string {
  if (!code) return "";
  return code.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
}

export function parseAdValoremRate(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const t = String(raw).trim();
  if (!t) return null;
  if (/^free$/i.test(t)) return 0;
  const m = t.match(/^(\d+(?:\.\d+)?)\s*%$/);
  if (m) return Number((Number(m[1]) / 100).toFixed(6));
  return null;
}

export function loadSnapshot(snapshotPath?: string): SnapshotRecord[] {
  const p =
    snapshotPath ??
    path.join(process.cwd(), "data", "hts", "us-hts-snapshot.json");
  if (!fs.existsSync(p)) return [];
  const raw = JSON.parse(fs.readFileSync(p, "utf8")) as SnapshotRecord[];
  return raw.map((r) => ({ ...r, code: normalizeHts(r.code) }));
}

export function editionInForce(
  records: SnapshotRecord[],
  entryDate: Date,
  jurisdiction = "US",
): string | null {
  const editions = new Map<string, Date>();
  for (const r of records) {
    if (r.jurisdiction !== jurisdiction) continue;
    const d = new Date(r.effectiveDate);
    if (d <= entryDate) {
      const existing = editions.get(r.edition);
      if (!existing || d > existing) editions.set(r.edition, d);
    }
  }
  if (editions.size === 0) return null;
  let best: string | null = null;
  let bestDate = new Date(0);
  for (const [edition, d] of editions) {
    if (d >= bestDate) {
      best = edition;
      bestDate = d;
    }
  }
  return best;
}

export function lookupHts(
  records: SnapshotRecord[],
  code: string,
  edition: string,
  jurisdiction = "US",
): SnapshotRecord | null {
  const n = normalizeHts(code);
  return (
    records.find(
      (r) => r.jurisdiction === jurisdiction && r.code === n && r.edition === edition,
    ) ?? null
  );
}

export function validateHtsCode(
  records: SnapshotRecord[],
  rawCode: string | null | undefined,
  entryDate: Date,
  jurisdiction = "US",
): {
  normalized: string;
  status: HtsStatus;
  notes: string;
  record: SnapshotRecord | null;
  bookRate: number | null;
} {
  const normalized = normalizeHts(rawCode);
  if (!normalized) {
    return {
      normalized: "",
      status: "invalid",
      notes: "HTS code is missing.",
      record: null,
      bookRate: null,
    };
  }

  if (jurisdiction === "US" && !/^\d+$/.test(normalized)) {
    return {
      normalized,
      status: "invalid",
      notes: "US HTS must be numeric after punctuation is stripped.",
      record: null,
      bookRate: null,
    };
  }

  if (jurisdiction === "US" && normalized.length < 8) {
    return {
      normalized,
      status: "truncated",
      notes: `US HTS ${normalized} is truncated (${normalized.length} digits; 8 or 10 expected).`,
      record: null,
      bookRate: null,
    };
  }

  const edition = editionInForce(records, entryDate, jurisdiction);
  if (!edition) {
    return {
      normalized,
      status: "unknown_edition",
      notes: "No tariff edition in force for the entry date in the bundled snapshot.",
      record: null,
      bookRate: null,
    };
  }

  const exact = lookupHts(records, normalized, edition, jurisdiction);
  if (exact) {
    if (exact.status === "replaced") {
      return {
        normalized,
        status: "replaced",
        notes: `Code replaced${exact.replacedBy ? ` by ${exact.replacedBy}` : ""} in edition ${edition}.`,
        record: exact,
        bookRate: parseAdValoremRate(exact.generalRate),
      };
    }
    if (exact.status === "invalid") {
      return {
        normalized,
        status: "invalid",
        notes: `Code marked invalid in edition ${edition}.`,
        record: exact,
        bookRate: parseAdValoremRate(exact.generalRate),
      };
    }
    return {
      normalized,
      status: "valid",
      notes: `Matched ${normalized} in edition ${edition} (${exact.effectiveDate}).`,
      record: exact,
      bookRate: parseAdValoremRate(exact.generalRate),
    };
  }

  if (jurisdiction === "US" && normalized.length === 10) {
    const eight = lookupHts(records, normalized.slice(0, 8), edition, jurisdiction);
    if (eight && eight.status === "valid") {
      return {
        normalized,
        status: "bad_suffix",
        notes: `Statistical suffix ${normalized.slice(8)} is not in edition ${edition}; 8-digit heading ${normalized.slice(0, 8)} exists.`,
        record: eight,
        bookRate: parseAdValoremRate(eight.generalRate),
      };
    }
  }

  return {
    normalized,
    status: "invalid",
    notes: `HTS ${normalized} is not in the ${edition} tariff snapshot.`,
    record: null,
    bookRate: null,
  };
}

export function descriptionMatchScore(lineDesc: string | null | undefined, bookDesc: string | null | undefined): number {
  if (!lineDesc || !bookDesc) return 0;
  const a = new Set(lineDesc.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2));
  const b = new Set(bookDesc.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2));
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter += 1;
  return inter / Math.min(a.size, b.size);
}

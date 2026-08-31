import * as XLSX from "xlsx";
import mammoth from "mammoth";
import path from "path";
import { autoMapColumns } from "../aliases";
import { LOW_CONFIDENCE_THRESHOLD } from "../constants";

export type ParsedTable = {
  headers: string[];
  rows: Record<string, string>[];
};

export type ParsedDocument = {
  kind: "sheet" | "text";
  tables: ParsedTable[];
  headings: string[];
  keyValues: Record<string, string>;
  text: string;
  confidence: number;
  warnings: string[];
};

function looksLikeUrl(name: string): boolean {
  return /^https?:\/\//i.test(name);
}

export function detectTypeFromName(
  filename: string,
  mime?: string | null,
): { extension: string; suggested: string } {
  const base = looksLikeUrl(filename) ? new URL(filename).pathname : filename;
  const ext = path.extname(base).toLowerCase().replace(".", "");
  const mimeHint = (mime || "").toLowerCase();
  const lower = filename.toLowerCase();

  let suggested = "other";
  if (/ace|7501|abi/.test(lower)) suggested = "ace_extract";
  else if (/screen|sdn|denied|ofac/.test(lower)) suggested = "screening_results";
  else if (/product|sku|catalog/.test(lower)) suggested = "other";
  else if (/policy/.test(lower)) suggested = "policy";
  else if (/control/.test(lower)) suggested = "control_plan";
  else if (/regulat|cfr|federal/.test(lower)) suggested = "regulatory_notice";
  else if (/origin|coo|certificate/.test(lower)) suggested = "certificate_of_origin";
  else if (/declaration|supplier/.test(lower)) suggested = "supplier_declaration";
  else if (/invoice/.test(lower)) suggested = "commercial_invoice";
  else if (/packing/.test(lower)) suggested = "packing_list";
  else if (/hts|tariff/.test(lower)) suggested = "tariff_hts";
  else if (/broker/.test(lower)) suggested = "broker_report";
  else if (ext === "csv" || ext === "xlsx" || ext === "xls") suggested = "broker_report";

  if (mimeHint.includes("spreadsheet") && suggested === "other") suggested = "broker_report";
  return { extension: ext, suggested };
}

export function parseSpreadsheet(buffer: Buffer): ParsedDocument {
  const wb = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const warnings: string[] = [];
  const tables: ParsedTable[] = [];
  for (const name of wb.SheetNames) {
    const sheet = wb.Sheets[name];
    const aoa = XLSX.utils.sheet_to_json<(string | number | Date | null)[]>(sheet, {
      header: 1,
      defval: "",
      raw: false,
    });
    if (!aoa.length) continue;
    const headers = (aoa[0] || []).map((h) => String(h ?? "").trim());
    if (headers.every((h) => !h)) {
      warnings.push(`Sheet ${name} has empty header row.`);
      continue;
    }
    const rows: Record<string, string>[] = [];
    for (const raw of aoa.slice(1)) {
      const row: Record<string, string> = {};
      let empty = true;
      headers.forEach((h, i) => {
        const v = raw[i] == null ? "" : String(raw[i]).trim();
        if (v) empty = false;
        row[h] = v;
      });
      if (!empty) rows.push(row);
    }
    tables.push({ headers, rows });
  }
  const primary = tables[0];
  const mapped = primary ? Object.keys(autoMapColumns(primary.headers)).length : 0;
  const confidence = primary ? Math.min(1, mapped / 6) : 0.2;
  return {
    kind: "sheet",
    tables,
    headings: wb.SheetNames,
    keyValues: {},
    text: "",
    confidence,
    warnings,
  };
}

function extractKeyValues(text: string): Record<string, string> {
  const kv: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z][A-Za-z0-9 /_-]{1,40})\s*[:–—-]\s*(.+)$/);
    if (m) kv[m[1].trim()] = m[2].trim();
  }
  return kv;
}

function extractHeadings(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 3 && l.length < 80 && (l === l.toUpperCase() || /^#{1,3}\s|^\d+[.)]\s/.test(l)));
}

function scoreTextExtract(text: string, kv: Record<string, string>, headings: string[]): number {
  if (!text.trim()) return 0.05;
  const words = text.split(/\s+/).filter(Boolean).length;
  let score = 0.15;
  if (words > 40) score += 0.2;
  if (words > 120) score += 0.15;
  score += Math.min(0.3, Object.keys(kv).length * 0.06);
  score += Math.min(0.2, headings.length * 0.05);
  if (/must|shall|hts|entry|duty|origin/i.test(text)) score += 0.1;
  return Math.min(0.95, score);
}

export async function parsePdf(buffer: Buffer): Promise<ParsedDocument> {
  const { createRequire } = await import("module");
  const require = createRequire(import.meta.url);
  // Load implementation directly — the package index runs a debug fixture when imported as a script.
  const pdfParse = require("pdf-parse/lib/pdf-parse.js") as (b: Buffer) => Promise<{ text: string }>;
  let text = "";
  const warnings: string[] = [];
  try {
    const result = await pdfParse(buffer);
    text = result.text || "";
  } catch (err) {
    warnings.push(`PDF parse failed: ${err instanceof Error ? err.message : String(err)}`);
  }
  const keyValues = extractKeyValues(text);
  const headings = extractHeadings(text);
  const confidence = scoreTextExtract(text, keyValues, headings);
  return {
    kind: "text",
    tables: [],
    headings,
    keyValues,
    text,
    confidence,
    warnings,
  };
}

export async function parseDocx(buffer: Buffer): Promise<ParsedDocument> {
  const result = await mammoth.extractRawText({ buffer });
  const text = result.value || "";
  const warnings = (result.messages || []).map((m) => m.message);
  const keyValues = extractKeyValues(text);
  const headings = extractHeadings(text);
  const confidence = scoreTextExtract(text, keyValues, headings);
  return {
    kind: "text",
    tables: [],
    headings,
    keyValues,
    text,
    confidence,
    warnings,
  };
}

export function parseText(buffer: Buffer): ParsedDocument {
  const text = buffer.toString("utf8");
  const keyValues = extractKeyValues(text);
  const headings = extractHeadings(text);
  return {
    kind: "text",
    tables: [],
    headings,
    keyValues,
    text,
    confidence: scoreTextExtract(text, keyValues, headings),
    warnings: [],
  };
}

export async function parseBuffer(
  buffer: Buffer,
  filename: string,
  mime?: string | null,
): Promise<ParsedDocument> {
  const { extension } = detectTypeFromName(filename, mime);
  if (["xlsx", "xls", "csv"].includes(extension)) return parseSpreadsheet(buffer);
  if (extension === "pdf" || mime === "application/pdf") return parsePdf(buffer);
  if (extension === "docx") return parseDocx(buffer);
  if (extension === "txt" || (mime || "").startsWith("text/")) return parseText(buffer);
  // sniff
  const head = buffer.subarray(0, 8).toString("utf8");
  if (head.startsWith("%PDF")) return parsePdf(buffer);
  if (head.includes("PK")) {
    try {
      return parseSpreadsheet(buffer);
    } catch {
      return parseDocx(buffer);
    }
  }
  return parseText(buffer);
}

export function isLowConfidence(parsed: ParsedDocument): boolean {
  if (parsed.kind === "sheet") return parsed.confidence < 0.25 && parsed.tables.every((t) => t.rows.length === 0);
  return parsed.confidence < LOW_CONFIDENCE_THRESHOLD;
}

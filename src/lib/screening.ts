import { prisma } from "./prisma";
import { SCREENING_WINDOW_DAYS } from "./constants";

export function withinWindow(screenedAt: Date, entryDate: Date, days = SCREENING_WINDOW_DAYS): boolean {
  const start = new Date(entryDate);
  start.setDate(start.getDate() - days);
  return screenedAt >= start && screenedAt <= entryDate;
}

export function partyMatches(a: string, b: string): boolean {
  const na = a.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const nb = b.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

export async function entryScreeningCoverage(entry: {
  id: string;
  ior: string | null;
  supplierName: string | null;
  entryDate: Date;
}) {
  const results = await prisma.screeningResult.findMany();
  const iorOk = entry.ior
    ? results.some(
        (r) =>
          r.role.toLowerCase() === "ior" &&
          partyMatches(r.party, entry.ior!) &&
          withinWindow(r.screenedAt, entry.entryDate),
      )
    : false;
  const supplierOk = entry.supplierName
    ? results.some(
        (r) =>
          r.role.toLowerCase() === "supplier" &&
          partyMatches(r.party, entry.supplierName!) &&
          withinWindow(r.screenedAt, entry.entryDate),
      )
    : false;
  return { iorOk, supplierOk, covered: Boolean(entry.ior && entry.supplierName && iorOk && supplierOk) };
}

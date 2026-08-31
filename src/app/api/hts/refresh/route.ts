import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { loadSnapshot, normalizeHts } from "@/lib/hts";

export async function POST() {
  let live = 0;
  let error: string | null = null;
  try {
    const res = await fetch("https://hts.usitc.gov/reststop/search?keyword=6109", {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`USITC HTTP ${res.status}`);
    const json = (await res.json()) as unknown;
    if (Array.isArray(json)) live = json.length;
    else live = 1;
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  const snapshot = loadSnapshot();
  let upserts = 0;
  for (const r of snapshot) {
    await prisma.htsRecord.upsert({
      where: {
        jurisdiction_code_edition: {
          jurisdiction: r.jurisdiction,
          code: normalizeHts(r.code),
          edition: r.edition,
        },
      },
      create: {
        jurisdiction: r.jurisdiction,
        code: normalizeHts(r.code),
        edition: r.edition,
        effectiveDate: new Date(r.effectiveDate),
        description: r.description,
        generalRate: r.generalRate,
        specialRate: r.specialRate ?? null,
        otherRate: r.otherRate ?? null,
        chapterNotes: r.chapterNotes ?? null,
        status: r.status,
        replacedBy: r.replacedBy ?? null,
        lastVerifiedAt: new Date(),
      },
      update: { lastVerifiedAt: new Date() },
    });
    upserts += 1;
  }

  return NextResponse.json({
    liveFetch: error ? "failed" : "ok",
    liveError: error,
    fallback: "bundled US HTS snapshot",
    snapshotRows: upserts,
    liveHintCount: live,
  });
}

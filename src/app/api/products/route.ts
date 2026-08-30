import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { recordProductHtsChange } from "@/lib/pipeline";
import { normalizeHts } from "@/lib/hts";

export async function POST(req: Request) {
  const body = await req.json();
  const sku = String(body.sku || "").trim();
  if (!sku) return NextResponse.json({ error: "SKU required." }, { status: 400 });
  const htsCode = body.htsCode ? normalizeHts(body.htsCode) : null;
  const created = await prisma.product.create({
    data: {
      sku,
      description: String(body.description || sku),
      jurisdiction: body.jurisdiction || "US",
      htsCode,
      tariffEdition: body.tariffEdition || null,
      tariffEffectiveDate: body.tariffEffectiveDate ? new Date(body.tariffEffectiveDate) : null,
      originCountry: body.originCountry || null,
      eccn: body.eccn || null,
      preferencePrograms: body.preferencePrograms || null,
      valuationNotes: body.valuationNotes || null,
      lastReviewedBy: "local user",
      lastReviewedAt: new Date(),
    },
  });
  if (htsCode) await recordProductHtsChange(created.id, null, htsCode, "Manual SKU create");
  return NextResponse.json(created);
}

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { recordProductHtsChange } from "@/lib/pipeline";
import { normalizeHts } from "@/lib/hts";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json();
  const current = await prisma.product.findUnique({ where: { id } });
  if (!current) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const htsCode = body.htsCode != null ? normalizeHts(body.htsCode) : current.htsCode;
  const updated = await prisma.product.update({
    where: { id },
    data: {
      description: body.description ?? current.description,
      htsCode,
      tariffEdition: body.tariffEdition ?? current.tariffEdition,
      originCountry: body.originCountry ?? current.originCountry,
      eccn: body.eccn ?? current.eccn,
      preferencePrograms: body.preferencePrograms ?? current.preferencePrograms,
      valuationNotes: body.valuationNotes ?? current.valuationNotes,
      lastReviewedBy: "local user",
      lastReviewedAt: new Date(),
    },
  });
  if (htsCode !== current.htsCode) {
    await recordProductHtsChange(id, current.htsCode, htsCode, String(body.reason || "SKU HTS edit"));
  }
  return NextResponse.json(updated);
}

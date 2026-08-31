import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { evaluateLine } from "@/lib/pipeline";
import { writeAudit } from "@/lib/audit";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json();
  const sku = String(body.sku || "").trim();
  const product = await prisma.product.findUnique({ where: { sku } });
  if (!product) return NextResponse.json({ error: "SKU not in master." }, { status: 404 });
  const current = await prisma.line.findUnique({ where: { id } });
  if (!current) return NextResponse.json({ error: "Line not found." }, { status: 404 });
  const keepLineHts = Boolean(body.keepLineHts);
  const line = await prisma.line.update({
    where: { id },
    data: {
      sku: product.sku,
      productId: product.id,
      hts: keepLineHts ? current.hts : product.htsCode,
      originCountry: current.originCountry || product.originCountry,
      eccn: current.eccn || product.eccn,
    },
  });
  await writeAudit({
    entityType: "Line",
    entityId: id,
    field: "sku",
    oldValue: current.sku,
    newValue: product.sku,
    reason: "Linked to SKU master",
  });
  await evaluateLine(id);
  return NextResponse.json(line);
}

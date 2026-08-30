import { NextResponse } from "next/server";
import fs from "fs";
import { prisma } from "@/lib/prisma";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc || !fs.existsSync(doc.storagePath)) {
    return NextResponse.json({ error: "File not retained." }, { status: 404 });
  }
  const buf = fs.readFileSync(doc.storagePath);
  return new NextResponse(buf, {
    headers: {
      "Content-Type": doc.mimeType || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${doc.filename}"`,
    },
  });
}

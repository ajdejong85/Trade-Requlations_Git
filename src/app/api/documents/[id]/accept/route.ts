import { NextResponse } from "next/server";
import { acceptDocument } from "@/lib/ingest/post";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  try {
    const doc = await acceptDocument(id);
    return NextResponse.json({ id: doc.id, status: doc.status });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}

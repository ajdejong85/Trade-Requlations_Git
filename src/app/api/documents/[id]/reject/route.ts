import { NextResponse } from "next/server";
import { rejectDocument } from "@/lib/ingest/post";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  try {
    const doc = await rejectDocument(id, String(body.reason || ""));
    return NextResponse.json({ id: doc.id, status: doc.status });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}

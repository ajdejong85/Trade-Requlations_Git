import { NextResponse } from "next/server";
import { saveColumnMap } from "@/lib/ingest/post";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json();
  const mapping = (body.mapping || {}) as Record<string, string>;
  const brokerId = body.brokerId ? String(body.brokerId) : null;
  const doc = await saveColumnMap(id, mapping, brokerId);
  return NextResponse.json({ id: doc.id, mapping });
}

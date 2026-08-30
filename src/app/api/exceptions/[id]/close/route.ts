import { NextResponse } from "next/server";
import { closeException } from "@/lib/exceptions";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  try {
    const updated = await closeException(id, String(body.reason || ""), body.status === "waived" ? "waived" : "closed");
    return NextResponse.json({ id: updated.id, status: updated.status });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}

import { NextResponse } from "next/server";
import { persistUpload } from "@/lib/ingest/post";
import { DOCUMENT_TYPES } from "@/lib/constants";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const form = await req.formData();
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  const typeOverride = String(form.get("type") || "") || null;
  const brokerId = String(form.get("brokerId") || "") || null;
  if (typeOverride && !DOCUMENT_TYPES.includes(typeOverride as (typeof DOCUMENT_TYPES)[number])) {
    return NextResponse.json({ error: "Unknown document type." }, { status: 400 });
  }
  if (!files.length) return NextResponse.json({ error: "No files uploaded." }, { status: 400 });

  const results = [];
  for (const file of files) {
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await persistUpload({
      buffer,
      filename: file.name,
      mimeType: file.type,
      source: "upload",
      typeOverride,
      brokerId,
    });
    results.push(result);
  }
  return NextResponse.json({ results });
}

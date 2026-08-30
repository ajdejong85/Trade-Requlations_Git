import { NextResponse } from "next/server";
import path from "path";
import { persistUpload } from "@/lib/ingest/post";

export const runtime = "nodejs";

function extFromContentType(ct: string | null): string {
  if (!ct) return "";
  const c = ct.split(";")[0].trim().toLowerCase();
  if (c === "text/csv") return ".csv";
  if (c.includes("spreadsheet") || c.includes("excel")) return ".xlsx";
  if (c === "application/pdf") return ".pdf";
  if (c.includes("wordprocessingml") || c.includes("msword")) return ".docx";
  if (c.startsWith("text/")) return ".txt";
  return "";
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const url = String(body.url || "").trim();
  const typeOverride = body.type ? String(body.type) : null;
  const brokerId = body.brokerId ? String(body.brokerId) : null;
  if (!/^https?:\/\//i.test(url)) {
    return NextResponse.json({ error: "Enter an http(s) URL." }, { status: 400 });
  }
  let res: Response;
  try {
    res = await fetch(url, { redirect: "follow" });
  } catch (err) {
    return NextResponse.json(
      { error: `URL fetch failed: ${err instanceof Error ? err.message : String(err)}` },
      { status: 502 },
    );
  }
  if (!res.ok) {
    return NextResponse.json(
      { error: `URL fetch returned HTTP ${res.status} ${res.statusText}.` },
      { status: 502 },
    );
  }
  const mime = res.headers.get("content-type");
  const buffer = Buffer.from(await res.arrayBuffer());
  const urlPath = (() => {
    try {
      return path.basename(new URL(url).pathname);
    } catch {
      return "download";
    }
  })();
  const ext = path.extname(urlPath) || extFromContentType(mime);
  const filename = urlPath && path.extname(urlPath) ? urlPath : `download${ext || ".bin"}`;
  const result = await persistUpload({
    buffer,
    filename,
    mimeType: mime,
    source: "url",
    sourceUrl: url,
    typeOverride,
    brokerId,
  });
  return NextResponse.json({ results: [result] });
}

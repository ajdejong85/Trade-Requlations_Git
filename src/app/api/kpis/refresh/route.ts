import { NextResponse } from "next/server";
import { computeAndStoreKpis } from "@/lib/kpis";

export async function POST() {
  const values = await computeAndStoreKpis();
  return NextResponse.json({ count: values.length });
}

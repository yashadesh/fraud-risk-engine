import { NextResponse } from "next/server";
import { getEngineHealth } from "@/lib/scoringEngine";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(getEngineHealth());
}

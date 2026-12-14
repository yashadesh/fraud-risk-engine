import { NextRequest, NextResponse } from "next/server";
import { sampleNextStreamTransaction } from "@/lib/scoringEngine";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;

  const injectFraud = searchParams.get("inject_fraud") === "true";
  const stepUpRaw = Number(searchParams.get("step_up_threshold") ?? "0.30");
  const blockRaw = Number(searchParams.get("block_threshold") ?? "0.75");

  const stepUpThreshold = Number.isFinite(stepUpRaw) ? stepUpRaw : 0.3;
  const blockThreshold = Number.isFinite(blockRaw) ? blockRaw : 0.75;

  if (
    stepUpThreshold <= 0 ||
    stepUpThreshold >= 1 ||
    blockThreshold <= 0 ||
    blockThreshold >= 1 ||
    stepUpThreshold >= blockThreshold
  ) {
    return NextResponse.json(
      {
        detail: `step_up_threshold (${stepUpThreshold}) must be strictly less than block_threshold (${blockThreshold}) and both in (0, 1).`,
      },
      { status: 422 }
    );
  }

  const result = sampleNextStreamTransaction({
    injectFraud,
    stepUpThreshold,
    blockThreshold,
  });

  return NextResponse.json(result);
}

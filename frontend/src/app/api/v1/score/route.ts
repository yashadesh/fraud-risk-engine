import { NextRequest, NextResponse } from "next/server";
import { scoreRawTransaction, type RawTransactionRow } from "@/lib/scoringEngine";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<RawTransactionRow> & {
      step_up_threshold?: number;
      block_threshold?: number;
    };

    const stepUpThreshold =
      typeof body.step_up_threshold === "number" ? body.step_up_threshold : 0.3;
    const blockThreshold =
      typeof body.block_threshold === "number" ? body.block_threshold : 0.75;

    if (stepUpThreshold >= blockThreshold) {
      return NextResponse.json(
        {
          detail: `step_up_threshold (${stepUpThreshold}) must be strictly less than block_threshold (${blockThreshold}).`,
        },
        { status: 422 }
      );
    }

    const row: RawTransactionRow = {
      Time: typeof body.Time === "number" ? body.Time : 0,
      Amount: typeof body.Amount === "number" ? body.Amount : 0,
      V1: body.V1 ?? 0,
      V2: body.V2 ?? 0,
      V3: body.V3 ?? 0,
      V4: body.V4 ?? 0,
      V5: body.V5 ?? 0,
      V6: body.V6 ?? 0,
      V7: body.V7 ?? 0,
      V8: body.V8 ?? 0,
      V9: body.V9 ?? 0,
      V10: body.V10 ?? 0,
      V11: body.V11 ?? 0,
      V12: body.V12 ?? 0,
      V13: body.V13 ?? 0,
      V14: body.V14 ?? 0,
      V15: body.V15 ?? 0,
      V16: body.V16 ?? 0,
      V17: body.V17 ?? 0,
      V18: body.V18 ?? 0,
      V19: body.V19 ?? 0,
      V20: body.V20 ?? 0,
      V21: body.V21 ?? 0,
      V22: body.V22 ?? 0,
      V23: body.V23 ?? 0,
      V24: body.V24 ?? 0,
      V25: body.V25 ?? 0,
      V26: body.V26 ?? 0,
      V27: body.V27 ?? 0,
      V28: body.V28 ?? 0,
    };

    const result = scoreRawTransaction(row, stepUpThreshold, blockThreshold, null);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ detail: "Invalid JSON payload." }, { status: 400 });
  }
}

import type {
  CurrencyCode,
  FeedTransaction,
  MicroserviceHealth,
  ScoringResponse,
} from "@/types/command-center";

export const MICROSERVICE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

const INR_PER_USD = 84.0;

export async function fetchMicroserviceHealth(): Promise<MicroserviceHealth> {
  const res = await fetch(`${MICROSERVICE_URL}/health`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Health check failed (${res.status})`);
  }
  return res.json();
}

export async function fetchNextStreamTransaction(params: {
  injectFraud: boolean;
  stepUpThreshold: number;
  blockThreshold: number;
}): Promise<ScoringResponse> {
  const query = new URLSearchParams({
    inject_fraud: String(params.injectFraud),
    step_up_threshold: params.stepUpThreshold.toFixed(2),
    block_threshold: params.blockThreshold.toFixed(2),
  });
  const res = await fetch(`${MICROSERVICE_URL}/api/v1/stream/next?${query.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
    throw new Error(err.detail || `Stream request failed (${res.status})`);
  }
  return res.json();
}

export function formatMoney(amountInr: number, currency: CurrencyCode): string {
  if (currency === "USD") {
    const usd = amountInr / INR_PER_USD;
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(usd);
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountInr);
}

export function buildPlainEnglishSummary(
  tx: FeedTransaction,
  currency: CurrencyCode
): string {
  const riskPct = `${(tx.fraud_probability * 100).toFixed(2)}%`;
  const amtText = formatMoney(tx.amount, currency);
  const blockPct = `${Math.round(tx.blockThresholdAtScore * 100)}%`;
  const stepUpPct = `${Math.round(tx.stepUpThresholdAtScore * 100)}%`;

  const riskDrivers = tx.top_reasons.filter((r) => r.direction === "INCREASES_RISK");
  const safeDrivers = tx.top_reasons.filter((r) => r.direction === "DECREASES_RISK");

  const describe = (r: { feature: string; value: number; shap_impact: number }) =>
    `${r.feature} (${r.value >= 0 ? "+" : ""}${r.value.toFixed(2)}, SHAP ${
      r.shap_impact >= 0 ? "+" : ""
    }${r.shap_impact.toFixed(2)})`;

  if (tx.decision === "HARD_BLOCK") {
    const primary = riskDrivers.slice(0, 2).map(describe).join(" and ");
    return `SentinelPay issued a HARD BLOCK at ${riskPct} fraud risk (exceeding the ${blockPct} block threshold) on this ${amtText} payment primarily because ${
      primary || describe(tx.top_reasons[0])
    } strongly elevated anomalous risk signals.`;
  }

  if (tx.decision === "FLAG_2FA") {
    const primary = (riskDrivers[0] ?? tx.top_reasons[0]);
    const counter = safeDrivers[0];
    return `SentinelPay routed this ${amtText} transaction to 2FA STEP-UP at ${riskPct} risk (between ${stepUpPct} and ${blockPct}) because ${describe(
      primary
    )} raised suspicion${
      counter ? `, partially offset by ${describe(counter)}` : ""
    }.`;
  }

  const primarySafe = safeDrivers.slice(0, 2).map(describe).join(" and ");
  if (primarySafe) {
    return `SentinelPay APPROVED this ${amtText} payment with low ${riskPct} fraud probability (below the ${stepUpPct} 2FA threshold), supported by normal behavioral patterns in ${primarySafe}.`;
  }
  const top = tx.top_reasons[0];
  return `SentinelPay APPROVED this ${amtText} payment with low ${riskPct} fraud probability (below the ${stepUpPct} 2FA threshold), keeping overall risk low despite minor variance in ${
    top ? describe(top) : "input features"
  }.`;
}

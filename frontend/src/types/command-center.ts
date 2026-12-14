export type DecisionLabel = "APPROVE" | "FLAG_2FA" | "HARD_BLOCK";
export type ShapDirection = "INCREASES_RISK" | "DECREASES_RISK";
export type CurrencyCode = "INR" | "USD";

export interface ShapReason {
  feature: string;
  value: number;
  shap_impact: number;
  direction: ShapDirection;
}

export interface ScoringResponse {
  transaction_id: string;
  amount: number;
  fraud_probability: number;
  decision: DecisionLabel;
  latency_ms: number;
  top_reasons: ShapReason[];
  actual_class: number | null;
}

export interface FeedTransaction extends ScoringResponse {
  receivedAt: string;
  isSimulatedAttack: boolean;
  stepUpThresholdAtScore: number;
  blockThresholdAtScore: number;
}

export interface MicroserviceHealth {
  status: "healthy" | "degraded";
  model_loaded: boolean;
  feature_count: number;
  test_sample_rows: number;
  test_sample_frauds: number;
  currency: string;
  artifacts: {
    model: boolean;
    scaler: boolean;
    explainer: boolean;
    feature_names: boolean;
    test_sample: boolean;
  };
}

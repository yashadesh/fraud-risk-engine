export type DecisionType = "APPROVED" | "STEP_UP_2FA" | "BLOCKED";
export type PsiStatus = "Healthy" | "Warning" | "Drift";
export type StreamSpeed = 1 | 5 | 20;

export interface ShapFeatureContribution {
  feature: string;
  shap_value: number;
  feature_value: number;
  raw_value: number;
  direction: "risk_increasing" | "risk_decreasing";
}

export interface FinancialImpact {
  friction_cost_eur: number;
  fraud_saved_eur: number;
  fraud_missed_eur: number;
  net_impact_eur: number;
  label: string;
}

export interface ScoredTransaction {
  transaction_id: string;
  decision: DecisionType;
  risk_score: number;
  latency_ms: number;
  amount: number;
  financial_impact: FinancialImpact;
  velocity_1m: number;
  psi_drift: number;
  psi_status: PsiStatus;
  psi_by_feature: Record<string, number>;
  top_shap_features: ShapFeatureContribution[];
  base_value: number;
  actual_class: number | null;
  is_injected?: boolean;
  timestamp: string;
  features: Record<string, number>;
}

export interface ThresholdCurvePoint {
  threshold: number;
  t_2fa: number;
  fraud_saved_eur: number;
  net_fraud_saved_eur: number;
  friction_cost_eur: number;
  catch_rate_pct: number;
  precision_pct: number;
}

export interface RecalculateResponse {
  t_2fa: number;
  t_block: number;
  net_fraud_saved_eur: number;
  gross_fraud_saved_eur: number;
  fp_friction_cost_eur: number;
  total_friction_cost_eur: number;
  fraud_missed_eur: number;
  catch_rate_pct: number;
  precision_pct: number;
  counts: {
    total: number;
    approved: number;
    step_up_2fa: number;
    blocked: number;
    true_positives: number;
    false_positives: number;
    false_negatives: number;
    true_negatives: number;
    total_frauds: number;
  };
  threshold_curve: ThresholdCurvePoint[];
}

export interface HealthResponse {
  status: string;
  engine: string;
  model_version?: number;
  is_training?: boolean;
  dataset_source: string;
  source_files?: string[];
  total_rows?: number;
  model_metrics: {
    roc_auc?: number;
    pr_auc?: number;
    precision_at_0_5?: number;
    recall_at_0_5?: number;
    f1_at_0_5?: number;
  };
  buffer_size: number;
  fraud_pool_size: number;
  velocity_1m: number;
  rolling_window_count: number;
  psi_drift: number;
  psi_status: PsiStatus;
  psi_by_feature: Record<string, number>;
}

export interface CsvFileInfo {
  name: string;
  size_mb: number;
  modified_at: string;
}

export interface DatasetStatusResponse {
  data_dir: string;
  csv_files: CsvFileInfo[];
  active_source: string;
  source_files: string[];
  model_version: number;
  is_training: boolean;
  train_rows: number;
  test_rows: number;
  total_rows: number;
  metrics: {
    roc_auc?: number;
    pr_auc?: number;
    precision_at_0_5?: number;
    recall_at_0_5?: number;
    f1_at_0_5?: number;
  };
  required_columns: string[];
}

export interface RetrainResponse {
  status: string;
  model_version: number;
  summary: {
    dataset_source: string;
    source_files: string[];
    total_rows: number;
    train_rows: number;
    test_rows: number;
    train_frauds: number;
    test_frauds: number;
    stream_size: number;
    stream_frauds: number;
    training_duration_sec: number;
    metrics: {
      roc_auc?: number;
      pr_auc?: number;
      precision_at_0_5?: number;
      recall_at_0_5?: number;
      f1_at_0_5?: number;
    };
  };
  csv_files: CsvFileInfo[];
}

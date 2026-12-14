"""
SentinelPay — Real-Time Fraud Decision, Drift & Explainability Engine (INR / ₹)
-------------------------------------------------------------------------------
FastAPI backend serving:
  - POST /api/score           : Real-time LightGBM + SHAP scoring & PSI drift update
  - GET  /api/stream          : SSE live transaction replay (1x / 5x / 20x)
  - POST /api/inject-fraud    : On-demand real held-out fraud attack injection
  - POST /api/recalculate     : Cost-sensitive threshold & financial simulator (INR)
  - GET  /api/health          : Engine telemetry, model metrics & PSI status
  - GET  /api/dataset/status  : Inspect data/*.csv files & active model stats
  - POST /api/dataset/upload  : Stream-upload 70MB+ CSV(s), retrain & hot-reload
  - POST /api/dataset/retrain : Scan data/*.csv, retrain & hot-reload live
  - POST /api/dataset/reload  : Hot-reload artifacts after CLI training
"""

from __future__ import annotations

import asyncio
import json
import math
import re
import sys
import time
import warnings
from collections import deque
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

warnings.filterwarnings("ignore", category=UserWarning)

BACKEND_DIR = Path(__file__).resolve().parent
ROOT_DIR = BACKEND_DIR.parent
DATA_DIR = ROOT_DIR / "data"
LEGACY_DATA_DIR = ROOT_DIR / "ml" / "data"
ARTIFACTS_DIR = BACKEND_DIR / "artifacts"

if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.ml.train import (  # noqa: E402
    CURRENCY_CODE,
    CURRENCY_SYMBOL,
    FEATURE_NAMES,
    SCALE_COLS,
    format_inr,
    run_training_pipeline,
)

V_COLS = [f"V{i}" for i in range(1, 29)]
DRIFT_FEATURES = ["V14", "V17", "V12", "Amount"]

# Indian Rupee (INR / ₹) 3-Tier Cost-Sensitive Policy
COST_2FA_FRICTION_INR = 180.0       # OTP / 3DS / UPI step-up challenge friction
COST_FP_BLOCK_CHURN_INR = 1_350.0   # False-positive card decline / customer churn cost
UPLOAD_CHUNK_BYTES = 2 * 1024 * 1024  # 2 MB streaming chunks for 70MB+ CSVs


# ---------------------------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------------------------
class ScoreRequest(BaseModel):
    transaction_id: str | None = None
    Time: float = Field(default=43200.0, description="Seconds elapsed since first transaction")
    Amount: float = Field(default=8500.0, ge=0.0, description="Transaction amount in INR (₹)")
    V1: float = 0.0
    V2: float = 0.0
    V3: float = 0.0
    V4: float = 0.0
    V5: float = 0.0
    V6: float = 0.0
    V7: float = 0.0
    V8: float = 0.0
    V9: float = 0.0
    V10: float = 0.0
    V11: float = 0.0
    V12: float = 0.0
    V13: float = 0.0
    V14: float = 0.0
    V15: float = 0.0
    V16: float = 0.0
    V17: float = 0.0
    V18: float = 0.0
    V19: float = 0.0
    V20: float = 0.0
    V21: float = 0.0
    V22: float = 0.0
    V23: float = 0.0
    V24: float = 0.0
    V25: float = 0.0
    V26: float = 0.0
    V27: float = 0.0
    V28: float = 0.0
    Class: int | None = None
    t_2fa: float = Field(default=0.35, ge=0.01, le=0.98)
    t_block: float = Field(default=0.75, ge=0.02, le=0.99)
    record_telemetry: bool = Field(
        default=True,
        description="Whether to record this transaction in rolling velocity/PSI trackers",
    )


class InjectFraudRequest(BaseModel):
    t_2fa: float = Field(default=0.35, ge=0.01, le=0.98)
    t_block: float = Field(default=0.75, ge=0.02, le=0.99)


class RecalculateRequest(BaseModel):
    t_2fa: float = Field(default=0.35, ge=0.01, le=0.98)
    t_block: float = Field(default=0.75, ge=0.02, le=0.99)


# ---------------------------------------------------------------------------
# In-Memory Engine State, Velocity & PSI Drift Tracker
# ---------------------------------------------------------------------------
@dataclass
class EngineState:
    model: Any = None
    scaler: Any = None
    explainer: Any = None
    baseline_stats: dict[str, Any] = field(default_factory=dict)
    test_stream: list[dict[str, Any]] = field(default_factory=list)
    fraud_pool: list[dict[str, Any]] = field(default_factory=list)
    buffer_scores: np.ndarray = field(default_factory=lambda: np.array([], dtype=float))
    buffer_amounts: np.ndarray = field(default_factory=lambda: np.array([], dtype=float))
    buffer_labels: np.ndarray = field(default_factory=lambda: np.array([], dtype=int))
    feature_names: list[str] = field(default_factory=lambda: list(FEATURE_NAMES))
    scale_columns: list[str] = field(default_factory=lambda: list(SCALE_COLS))

    rolling_features: deque[dict[str, float]] = field(default_factory=lambda: deque(maxlen=100))
    rolling_timestamps: deque[float] = field(default_factory=deque)

    fraud_cursor: int = 0
    inject_counter: int = 0
    manual_counter: int = 0
    model_version: int = 1
    is_training: bool = False

    def record_transaction(self, raw_txn: dict[str, Any]) -> tuple[int, float, str, dict[str, float]]:
        now = time.time()
        self.rolling_timestamps.append(now)
        cutoff = now - 60.0
        while self.rolling_timestamps and self.rolling_timestamps[0] < cutoff:
            self.rolling_timestamps.popleft()

        self.rolling_features.append(
            {feat: float(raw_txn.get(feat, 0.0)) for feat in DRIFT_FEATURES}
        )
        psi_overall, psi_status, psi_by_feature = self.compute_live_psi()
        return len(self.rolling_timestamps), psi_overall, psi_status, psi_by_feature

    def current_velocity_1m(self) -> int:
        now = time.time()
        cutoff = now - 60.0
        while self.rolling_timestamps and self.rolling_timestamps[0] < cutoff:
            self.rolling_timestamps.popleft()
        return len(self.rolling_timestamps)

    def compute_live_psi(self) -> tuple[float, str, dict[str, float]]:
        baseline_features = self.baseline_stats.get("features", {})
        window_size = len(self.rolling_features)

        if window_size == 0 or not baseline_features:
            zeros = {feat: 0.0 for feat in DRIFT_FEATURES}
            return 0.0, "Healthy", zeros

        eps = 1e-4
        psi_by_feature: dict[str, float] = {}
        prior_strength = max(0.0, 20.0 - float(window_size))

        for feat in DRIFT_FEATURES:
            stats = baseline_features.get(feat)
            if not stats:
                psi_by_feature[feat] = 0.0
                continue

            bin_edges = stats["bin_edges"]
            expected = np.asarray(stats["expected_proportions"], dtype=float)
            expected = np.maximum(expected, eps)
            expected = expected / expected.sum()

            observed_vals = np.array([row[feat] for row in self.rolling_features], dtype=float)
            counts, _ = np.histogram(observed_vals, bins=bin_edges)

            if prior_strength > 0:
                actual = (counts + prior_strength * expected) / (window_size + prior_strength)
            else:
                actual = counts / float(window_size)

            actual = np.maximum(actual, eps)
            actual = actual / actual.sum()

            psi_val = float(np.sum((actual - expected) * np.log(actual / expected)))
            psi_by_feature[feat] = round(max(0.0, psi_val), 4)

        overall_psi = round(float(np.mean(list(psi_by_feature.values()))), 4)
        if overall_psi >= 0.25:
            status = "Drift"
        elif overall_psi >= 0.10:
            status = "Warning"
        else:
            status = "Healthy"

        return overall_psi, status, psi_by_feature


engine = EngineState()
retrain_lock = asyncio.Lock()


# ---------------------------------------------------------------------------
# Feature Engineering (Hour_of_Day & Log_Amount) + RobustScaler + SHAP
# ---------------------------------------------------------------------------
def build_feature_frame(raw_records: list[dict[str, Any]]) -> pd.DataFrame:
    """
    Reproduce exact training pipeline features:
      - Hour_of_Day = (Time / 3600) % 24
      - Log_Amount  = log1p(Amount)
      - Scale ["Time", "Amount", "Hour_of_Day", "Log_Amount"] with RobustScaler
      - Keep V1-V28 unscaled
    """
    rows = []
    for rec in raw_records:
        t_val = float(rec.get("Time", 0.0))
        amt_val = max(0.0, float(rec.get("Amount", 0.0)))
        row_dict: dict[str, float] = {
            "Time": t_val,
            "Amount": amt_val,
            "Hour_of_Day": (t_val / 3600.0) % 24.0,
            "Log_Amount": math.log1p(amt_val),
        }
        for col in V_COLS:
            row_dict[col] = float(rec.get(col, 0.0))
        rows.append(row_dict)

    df = pd.DataFrame(rows)
    df[engine.scale_columns] = engine.scaler.transform(df[engine.scale_columns])
    return df[engine.feature_names]


def extract_shap_vector(X_single: pd.DataFrame) -> tuple[np.ndarray, float]:
    raw_shap = engine.explainer.shap_values(X_single)
    if isinstance(raw_shap, list):
        arr = np.asarray(raw_shap[-1], dtype=float)
        shap_vec = arr[0] if arr.ndim == 2 else arr.reshape(-1)
    else:
        arr = np.asarray(raw_shap, dtype=float)
        if arr.ndim == 3:
            shap_vec = arr[0, :, -1]
        elif arr.ndim == 2:
            shap_vec = arr[0]
        else:
            shap_vec = arr.reshape(-1)

    ev = engine.explainer.expected_value
    if isinstance(ev, (list, tuple, np.ndarray)):
        ev_arr = np.asarray(ev, dtype=float).reshape(-1)
        base_val = float(ev_arr[-1])
    else:
        base_val = float(ev)

    return shap_vec, base_val


def load_artifacts_into_engine(reset_telemetry: bool = True) -> None:
    """Load (or hot-reload) all exported ML artifacts from backend/artifacts/."""
    required = [
        "model.joblib",
        "scaler.joblib",
        "explainer.joblib",
        "feature_names.json",
    ]
    missing = [f for f in required if not (ARTIFACTS_DIR / f).exists()]
    if missing:
        raise RuntimeError(
            f"Missing required ML artifacts in {ARTIFACTS_DIR}: {missing}. "
            "Run `python backend/ml/train.py` first."
        )

    engine.model = joblib.load(ARTIFACTS_DIR / "model.joblib")
    engine.scaler = joblib.load(ARTIFACTS_DIR / "scaler.joblib")
    engine.explainer = joblib.load(ARTIFACTS_DIR / "explainer.joblib")

    with open(ARTIFACTS_DIR / "feature_names.json", "r", encoding="utf-8") as f:
        engine.feature_names = json.load(f)

    baseline_path = ARTIFACTS_DIR / "baseline_stats.json"
    if baseline_path.exists():
        with open(baseline_path, "r", encoding="utf-8") as f:
            engine.baseline_stats = json.load(f)
    else:
        engine.baseline_stats = {}

    engine.scale_columns = engine.baseline_stats.get("scale_columns", list(SCALE_COLS))

    # Load test stream from test_stream.json or directly from test_sample.parquet
    stream_path = ARTIFACTS_DIR / "test_stream.json"
    parquet_path = ARTIFACTS_DIR / "test_sample.parquet"
    if stream_path.exists():
        with open(stream_path, "r", encoding="utf-8") as f:
            engine.test_stream = json.load(f)
    elif parquet_path.exists():
        sample_df = pd.read_parquet(parquet_path).head(600)
        engine.test_stream = [
            {
                "transaction_id": f"TXN-{100001 + i}",
                "Time": round(float(r["Time"]), 2),
                "Amount": round(float(r["Amount"]), 2),
                "Class": int(r["Class"]),
                **{col: round(float(r[col]), 6) for col in V_COLS},
            }
            for i, (_, r) in enumerate(sample_df.iterrows())
        ]
    else:
        engine.test_stream = []

    X_buf = build_feature_frame(engine.test_stream)
    engine.buffer_scores = engine.model.predict_proba(X_buf)[:, 1].astype(float)
    engine.buffer_amounts = np.array([float(r["Amount"]) for r in engine.test_stream], dtype=float)
    engine.buffer_labels = np.array([int(r.get("Class", 0)) for r in engine.test_stream], dtype=int)

    # Sort fraud pool by descending predicted score so live demo clicks hit dramatic attacks first
    fraud_with_scores = [
        (float(engine.buffer_scores[i]), row)
        for i, row in enumerate(engine.test_stream)
        if int(row.get("Class", 0)) == 1
    ]
    fraud_with_scores.sort(key=lambda pair: pair[0], reverse=True)
    engine.fraud_pool = [row for _, row in fraud_with_scores]
    engine.fraud_cursor = 0

    if reset_telemetry:
        engine.rolling_features.clear()
        engine.rolling_timestamps.clear()

    engine.model_version += 1

    if len(X_buf) > 0:
        _ = extract_shap_vector(X_buf.iloc[[0]])

    print(
        f"[SentinelPay API] Loaded INR artifacts v{engine.model_version} "
        f"(source={engine.baseline_stats.get('dataset_source')}, "
        f"buffered={len(engine.test_stream)}, fraud_pool={len(engine.fraud_pool)})."
    )


def evaluate_decision(
    risk_score: float,
    amount: float,
    t_2fa: float,
    t_block: float,
    actual_class: int | None = None,
) -> tuple[str, dict[str, Any]]:
    """
    3-Tier Cost-Sensitive Decision Logic in Indian Rupees (INR / ₹):
      - score < t_2fa             -> APPROVED (Friction cost: ₹0)
      - t_2fa <= score < t_block  -> STEP_UP_2FA (OTP/3DS Friction cost: ₹180)
      - score >= t_block          -> BLOCKED (FP churn cost: ₹1,350; TP savings: Amount)
    """
    if risk_score >= t_block:
        decision = "BLOCKED"
        if actual_class == 1:
            friction_cost = 0.0
            fraud_saved = amount
            fraud_missed = 0.0
            net_impact = amount
            label = f"+{format_inr(amount)} fraud saved"
        elif actual_class == 0:
            friction_cost = COST_FP_BLOCK_CHURN_INR
            fraud_saved = 0.0
            fraud_missed = 0.0
            net_impact = -COST_FP_BLOCK_CHURN_INR
            label = f"-{format_inr(COST_FP_BLOCK_CHURN_INR)} FP churn cost"
        else:
            friction_cost = round((1.0 - risk_score) * COST_FP_BLOCK_CHURN_INR, 2)
            fraud_saved = round(risk_score * amount, 2)
            fraud_missed = 0.0
            net_impact = round(fraud_saved - friction_cost, 2)
            label = f"Est. {format_inr(net_impact)} net"
    elif risk_score >= t_2fa:
        decision = "STEP_UP_2FA"
        friction_cost = COST_2FA_FRICTION_INR
        if actual_class == 1:
            fraud_saved = amount
            fraud_missed = 0.0
            net_impact = amount - COST_2FA_FRICTION_INR
            label = f"+{format_inr(net_impact)} caught via 2FA"
        elif actual_class == 0:
            fraud_saved = 0.0
            fraud_missed = 0.0
            net_impact = -COST_2FA_FRICTION_INR
            label = f"-{format_inr(COST_2FA_FRICTION_INR)} 2FA friction"
        else:
            fraud_saved = round(risk_score * amount, 2)
            fraud_missed = 0.0
            net_impact = round(fraud_saved - COST_2FA_FRICTION_INR, 2)
            label = f"-{format_inr(COST_2FA_FRICTION_INR)} 2FA challenge"
    else:
        decision = "APPROVED"
        friction_cost = 0.0
        if actual_class == 1:
            fraud_saved = 0.0
            fraud_missed = amount
            net_impact = -amount
            label = f"-{format_inr(amount)} missed fraud"
        else:
            fraud_saved = 0.0
            fraud_missed = 0.0
            net_impact = 0.0
            label = "₹0.00 friction"

    return decision, {
        "currency": CURRENCY_CODE,
        "currency_symbol": CURRENCY_SYMBOL,
        "friction_cost_inr": round(friction_cost, 2),
        "fraud_saved_inr": round(fraud_saved, 2),
        "fraud_missed_inr": round(fraud_missed, 2),
        "net_impact_inr": round(net_impact, 2),
        # Backwards-compatible aliases
        "friction_cost_eur": round(friction_cost, 2),
        "fraud_saved_eur": round(fraud_saved, 2),
        "fraud_missed_eur": round(fraud_missed, 2),
        "net_impact_eur": round(net_impact, 2),
        "label": label,
    }


def score_single_transaction(
    raw_txn: dict[str, Any],
    t_2fa: float,
    t_block: float,
    record_telemetry: bool = True,
    is_injected: bool = False,
) -> dict[str, Any]:
    if t_2fa >= t_block:
        t_2fa = max(0.01, round(t_block - 0.05, 4))

    t_start = time.perf_counter()

    X_single = build_feature_frame([raw_txn])
    risk_score = float(engine.model.predict_proba(X_single)[0, 1])
    shap_vec, base_val = extract_shap_vector(X_single)

    latency_ms = round((time.perf_counter() - t_start) * 1000.0, 2)

    amount = round(max(0.0, float(raw_txn.get("Amount", 0.0))), 2)
    actual_class = raw_txn.get("Class")
    if actual_class is not None:
        actual_class = int(actual_class)

    decision, financial_impact = evaluate_decision(
        risk_score=risk_score,
        amount=amount,
        t_2fa=t_2fa,
        t_block=t_block,
        actual_class=actual_class,
    )

    if record_telemetry:
        velocity_1m, psi_drift, psi_status, psi_by_feature = engine.record_transaction(raw_txn)
    else:
        velocity_1m = engine.current_velocity_1m()
        psi_drift, psi_status, psi_by_feature = engine.compute_live_psi()

    t_val = float(raw_txn.get("Time", 0.0))
    derived_raw = {
        "Hour_of_Day": round((t_val / 3600.0) % 24.0, 2),
        "Log_Amount": round(math.log1p(amount), 4),
    }

    order = np.argsort(np.abs(shap_vec))[::-1][:5]
    top_shap_features = []
    for idx in order:
        fname = engine.feature_names[int(idx)]
        sval = float(shap_vec[int(idx)])
        scaled_val = float(X_single.iloc[0, int(idx)])
        if fname in raw_txn:
            raw_val = float(raw_txn[fname])
        elif fname in derived_raw:
            raw_val = derived_raw[fname]
        else:
            raw_val = round(scaled_val, 4)
        top_shap_features.append(
            {
                "feature": fname,
                "shap_value": round(sval, 4),
                "feature_value": round(scaled_val, 4),
                "raw_value": round(raw_val, 4),
                "direction": "risk_increasing" if sval >= 0 else "risk_decreasing",
            }
        )

    txn_id = raw_txn.get("transaction_id")
    if not txn_id:
        engine.manual_counter += 1
        txn_id = f"SIM-{50000 + engine.manual_counter}"

    raw_features_export: dict[str, float] = {
        "Time": round(t_val, 2),
        "Amount": amount,
    }
    for col in V_COLS:
        raw_features_export[col] = round(float(raw_txn.get(col, 0.0)), 6)

    return {
        "transaction_id": txn_id,
        "currency": CURRENCY_CODE,
        "currency_symbol": CURRENCY_SYMBOL,
        "decision": decision,
        "risk_score": round(risk_score, 4),
        "latency_ms": latency_ms,
        "amount": amount,
        "financial_impact": financial_impact,
        "velocity_1m": velocity_1m,
        "psi_drift": psi_drift,
        "psi_status": psi_status,
        "psi_by_feature": psi_by_feature,
        "top_shap_features": top_shap_features,
        "base_value": round(base_val, 4),
        "actual_class": actual_class,
        "is_injected": is_injected,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "features": raw_features_export,
    }


def evaluate_buffer_thresholds(t_2fa: float, t_block: float) -> dict[str, Any]:
    scores = engine.buffer_scores
    amounts = engine.buffer_amounts
    labels = engine.buffer_labels

    blocked_mask = scores >= t_block
    step_up_mask = (scores >= t_2fa) & (scores < t_block)
    approved_mask = scores < t_2fa
    flagged_mask = blocked_mask | step_up_mask

    is_fraud = labels == 1
    is_legit = labels == 0

    caught_fraud_mask = flagged_mask & is_fraud
    missed_fraud_mask = approved_mask & is_fraud

    gross_fraud_saved = float(amounts[caught_fraud_mask].sum())
    fraud_missed = float(amounts[missed_fraud_mask].sum())

    fp_step_up_count = int((step_up_mask & is_legit).sum())
    fp_block_count = int((blocked_mask & is_legit).sum())
    tp_step_up_count = int((step_up_mask & is_fraud).sum())

    fp_friction_cost = (
        fp_step_up_count * COST_2FA_FRICTION_INR
        + fp_block_count * COST_FP_BLOCK_CHURN_INR
    )
    total_friction_cost = fp_friction_cost + tp_step_up_count * COST_2FA_FRICTION_INR
    net_fraud_saved = gross_fraud_saved - total_friction_cost

    tp = int(caught_fraud_mask.sum())
    fp = int((flagged_mask & is_legit).sum())
    fn = int(missed_fraud_mask.sum())
    tn = int((approved_mask & is_legit).sum())

    total_frauds = int(is_fraud.sum())
    catch_rate_pct = (tp / total_frauds * 100.0) if total_frauds > 0 else 0.0
    precision_pct = (tp / (tp + fp) * 100.0) if (tp + fp) > 0 else 100.0

    return {
        "currency": CURRENCY_CODE,
        "currency_symbol": CURRENCY_SYMBOL,
        "net_fraud_saved_inr": round(net_fraud_saved, 2),
        "gross_fraud_saved_inr": round(gross_fraud_saved, 2),
        "fp_friction_cost_inr": round(fp_friction_cost, 2),
        "total_friction_cost_inr": round(total_friction_cost, 2),
        "fraud_missed_inr": round(fraud_missed, 2),
        # Backwards-compatible keys
        "net_fraud_saved_eur": round(net_fraud_saved, 2),
        "gross_fraud_saved_eur": round(gross_fraud_saved, 2),
        "fp_friction_cost_eur": round(fp_friction_cost, 2),
        "total_friction_cost_eur": round(total_friction_cost, 2),
        "fraud_missed_eur": round(fraud_missed, 2),
        "catch_rate_pct": round(catch_rate_pct, 2),
        "precision_pct": round(precision_pct, 2),
        "counts": {
            "total": int(len(scores)),
            "approved": int(approved_mask.sum()),
            "step_up_2fa": int(step_up_mask.sum()),
            "blocked": int(blocked_mask.sum()),
            "true_positives": tp,
            "false_positives": fp,
            "false_negatives": fn,
            "true_negatives": tn,
            "total_frauds": total_frauds,
        },
    }


def _safe_csv_filename(raw_name: str) -> str:
    base = Path(raw_name or "creditcard.csv").name
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    if not cleaned.lower().endswith(".csv"):
        cleaned = f"{cleaned}.csv"
    return cleaned


def _list_data_dir_csvs() -> list[dict[str, Any]]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    items: list[dict[str, Any]] = []
    for folder in [DATA_DIR, LEGACY_DATA_DIR]:
        if not folder.exists():
            continue
        for p in sorted(folder.glob("*.csv")):
            if not p.is_file():
                continue
            stat = p.stat()
            items.append(
                {
                    "name": p.name,
                    "size_mb": round(stat.st_size / (1024 * 1024), 2),
                    "modified_at": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat(),
                }
            )
    return items


# ---------------------------------------------------------------------------
# FastAPI Lifespan & App Initialization
# ---------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_artifacts_into_engine(reset_telemetry=True)
    yield


app = FastAPI(
    title="SentinelPay Real-Time Fraud Decision, Drift & Explainability Engine (INR)",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Core Scoring, Streaming & Simulation Endpoints
# ---------------------------------------------------------------------------
@app.get("/api/health")
async def health() -> dict[str, Any]:
    psi_drift, psi_status, psi_by_feature = engine.compute_live_psi()
    return {
        "status": "ok",
        "engine": "SentinelPay Risk Engine",
        "currency": CURRENCY_CODE,
        "currency_symbol": CURRENCY_SYMBOL,
        "model_version": engine.model_version,
        "is_training": engine.is_training,
        "dataset_source": engine.baseline_stats.get("dataset_source", "unknown"),
        "source_files": engine.baseline_stats.get("source_files", []),
        "total_rows": engine.baseline_stats.get(
            "total_rows",
            engine.baseline_stats.get("train_rows", 0) + engine.baseline_stats.get("test_rows", 0),
        ),
        "model_metrics": engine.baseline_stats.get("metrics", {}),
        "buffer_size": len(engine.test_stream),
        "fraud_pool_size": len(engine.fraud_pool),
        "velocity_1m": engine.current_velocity_1m(),
        "rolling_window_count": len(engine.rolling_features),
        "psi_drift": psi_drift,
        "psi_status": psi_status,
        "psi_by_feature": psi_by_feature,
    }


@app.post("/api/score")
async def score_endpoint(payload: ScoreRequest) -> dict[str, Any]:
    if payload.t_2fa >= payload.t_block:
        raise HTTPException(
            status_code=422,
            detail="t_2fa must be strictly less than t_block.",
        )

    raw_txn = payload.model_dump(exclude={"t_2fa", "t_block", "record_telemetry"})
    return score_single_transaction(
        raw_txn=raw_txn,
        t_2fa=payload.t_2fa,
        t_block=payload.t_block,
        record_telemetry=payload.record_telemetry,
        is_injected=False,
    )


@app.get("/api/stream")
async def stream_transactions(
    request: Request,
    speed: int = Query(default=1, description="Playback speed multiplier: 1, 5, or 20"),
    t_2fa: float = Query(default=0.35, ge=0.01, le=0.98),
    t_block: float = Query(default=0.75, ge=0.02, le=0.99),
) -> StreamingResponse:
    if speed not in (1, 5, 20):
        speed = 1
    if t_2fa >= t_block:
        t_2fa = max(0.01, round(t_block - 0.05, 4))

    interval_sec = 1.0 / float(speed)

    async def event_generator():
        idx = 0
        lap = 0
        seen_version = engine.model_version
        while True:
            if await request.is_disconnected():
                break

            if engine.model_version != seen_version:
                seen_version = engine.model_version
                idx = 0
                lap = 0

            total = len(engine.test_stream)
            if total == 0:
                await asyncio.sleep(0.5)
                continue

            base_txn = engine.test_stream[idx % total]
            txn_copy = dict(base_txn)
            if lap > 0:
                txn_copy["transaction_id"] = f"{base_txn['transaction_id']}-R{lap}"

            result = score_single_transaction(
                raw_txn=txn_copy,
                t_2fa=t_2fa,
                t_block=t_block,
                record_telemetry=True,
                is_injected=False,
            )

            yield f"data: {json.dumps(result)}\n\n"

            idx += 1
            if idx >= total:
                idx = 0
                lap += 1

            await asyncio.sleep(interval_sec)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/api/inject-fraud")
async def inject_fraud(payload: InjectFraudRequest | None = None) -> dict[str, Any]:
    req = payload or InjectFraudRequest()
    if req.t_2fa >= req.t_block:
        raise HTTPException(
            status_code=422,
            detail="t_2fa must be strictly less than t_block.",
        )
    if not engine.fraud_pool:
        raise HTTPException(status_code=404, detail="No fraud transactions available in test pool.")

    fraud_txn = dict(engine.fraud_pool[engine.fraud_cursor % len(engine.fraud_pool)])
    engine.fraud_cursor += 1
    engine.inject_counter += 1
    fraud_txn["transaction_id"] = f"ATK-{9000 + engine.inject_counter}"

    return score_single_transaction(
        raw_txn=fraud_txn,
        t_2fa=req.t_2fa,
        t_block=req.t_block,
        record_telemetry=True,
        is_injected=True,
    )


@app.post("/api/recalculate")
async def recalculate_thresholds(payload: RecalculateRequest) -> dict[str, Any]:
    if payload.t_2fa >= payload.t_block:
        raise HTTPException(
            status_code=422,
            detail="t_2fa must be strictly less than t_block.",
        )

    current = evaluate_buffer_thresholds(payload.t_2fa, payload.t_block)

    gap = max(0.05, payload.t_block - payload.t_2fa)
    curve_points: list[dict[str, Any]] = []
    for raw_t in np.linspace(0.10, 0.95, 18):
        tb = round(float(raw_t), 2)
        t2 = round(max(0.02, min(tb - 0.04, tb - gap * 0.55)), 2)
        pt_eval = evaluate_buffer_thresholds(t2, tb)
        curve_points.append(
            {
                "threshold": tb,
                "t_2fa": t2,
                "fraud_saved_eur": pt_eval["gross_fraud_saved_inr"],
                "net_fraud_saved_eur": pt_eval["net_fraud_saved_inr"],
                "friction_cost_eur": pt_eval["fp_friction_cost_inr"],
                "fraud_saved_inr": pt_eval["gross_fraud_saved_inr"],
                "net_fraud_saved_inr": pt_eval["net_fraud_saved_inr"],
                "friction_cost_inr": pt_eval["fp_friction_cost_inr"],
                "catch_rate_pct": pt_eval["catch_rate_pct"],
                "precision_pct": pt_eval["precision_pct"],
            }
        )

    return {
        "t_2fa": payload.t_2fa,
        "t_block": payload.t_block,
        **current,
        "threshold_curve": curve_points,
    }


# ---------------------------------------------------------------------------
# Dataset Manager, 70MB+ Streaming Upload & Live Hot-Reload Endpoints
# ---------------------------------------------------------------------------
@app.get("/api/dataset/status")
async def dataset_status() -> dict[str, Any]:
    return {
        "currency": CURRENCY_CODE,
        "currency_symbol": CURRENCY_SYMBOL,
        "data_dir": str(DATA_DIR),
        "csv_files": _list_data_dir_csvs(),
        "active_source": engine.baseline_stats.get("dataset_source", "synthetic_inr_fallback"),
        "source_files": engine.baseline_stats.get("source_files", []),
        "model_version": engine.model_version,
        "is_training": engine.is_training,
        "train_rows": engine.baseline_stats.get("train_rows", 0),
        "test_rows": engine.baseline_stats.get("test_rows", 0),
        "total_rows": engine.baseline_stats.get(
            "total_rows",
            engine.baseline_stats.get("train_rows", 0) + engine.baseline_stats.get("test_rows", 0),
        ),
        "metrics": engine.baseline_stats.get("metrics", {}),
        "required_columns": ["Time", "V1..V28", "Amount", "Class"],
    }


@app.post("/api/dataset/upload")
async def upload_csv_and_retrain(
    files: list[UploadFile] = File(...),
    replace_existing: bool = Form(default=True),
    fx_rate: float = Form(default=1.0),
) -> dict[str, Any]:
    if not files:
        raise HTTPException(status_code=400, detail="No CSV files provided.")

    if retrain_lock.locked():
        raise HTTPException(status_code=409, detail="A training job is already in progress.")

    async with retrain_lock:
        engine.is_training = True
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        saved_paths: list[Path] = []
        backup_files: list[tuple[Path, Path]] = []

        try:
            if replace_existing:
                for folder in [DATA_DIR, LEGACY_DATA_DIR]:
                    if not folder.exists():
                        continue
                    for existing in folder.glob("*.csv"):
                        bak = existing.with_suffix(".csv.bak")
                        existing.rename(bak)
                        backup_files.append((bak, existing))

            for upload in files:
                safe_name = _safe_csv_filename(upload.filename or "creditcard.csv")
                dest = DATA_DIR / safe_name
                bytes_written = 0
                with open(dest, "wb") as out_f:
                    while True:
                        chunk = await upload.read(UPLOAD_CHUNK_BYTES)
                        if not chunk:
                            break
                        out_f.write(chunk)
                        bytes_written += len(chunk)
                await upload.close()
                if bytes_written == 0:
                    raise ValueError(f"Uploaded file '{safe_name}' is empty.")
                saved_paths.append(dest)

            summary = await asyncio.to_thread(run_training_pipeline, None, fx_rate)
            await asyncio.to_thread(load_artifacts_into_engine, True)

            for bak, _ in backup_files:
                if bak.exists():
                    bak.unlink()

            return {
                "status": "retrained",
                "model_version": engine.model_version,
                "summary": summary,
                "csv_files": _list_data_dir_csvs(),
            }
        except Exception as exc:
            for p in saved_paths:
                if p.exists():
                    p.unlink()
            for bak, orig in backup_files:
                if bak.exists():
                    bak.rename(orig)
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        finally:
            engine.is_training = False


@app.post("/api/dataset/retrain")
async def retrain_from_data_dir(fx_rate: float = Query(default=1.0)) -> dict[str, Any]:
    if retrain_lock.locked():
        raise HTTPException(status_code=409, detail="A training job is already in progress.")

    async with retrain_lock:
        engine.is_training = True
        try:
            summary = await asyncio.to_thread(run_training_pipeline, None, fx_rate)
            await asyncio.to_thread(load_artifacts_into_engine, True)
            return {
                "status": "retrained",
                "model_version": engine.model_version,
                "summary": summary,
                "csv_files": _list_data_dir_csvs(),
            }
        except Exception as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        finally:
            engine.is_training = False


@app.post("/api/dataset/reload")
async def reload_artifacts() -> dict[str, Any]:
    await asyncio.to_thread(load_artifacts_into_engine, True)
    return {
        "status": "reloaded",
        "currency": CURRENCY_CODE,
        "model_version": engine.model_version,
        "dataset_source": engine.baseline_stats.get("dataset_source", "unknown"),
        "metrics": engine.baseline_stats.get("metrics", {}),
    }

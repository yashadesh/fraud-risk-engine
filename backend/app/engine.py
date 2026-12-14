"""Singleton real-time fraud scoring & SHAP explainability engine."""

from __future__ import annotations

import json
import logging
import math
import threading
import time
import uuid
import warnings
from pathlib import Path
from typing import Any, Literal

import joblib
import numpy as np
import pandas as pd

from .schemas import (
    ArtifactReadiness,
    HealthResponse,
    ScoringResponse,
    ShapReason,
    TransactionInput,
)

warnings.filterwarnings("ignore", category=UserWarning)

logger = logging.getLogger("sentinelpay.app.engine")

BACKEND_DIR = Path(__file__).resolve().parent.parent
DEFAULT_ARTIFACTS_DIR = BACKEND_DIR / "artifacts"

V_COLS = [f"V{i}" for i in range(1, 29)]
SCALE_COLS = ["Time", "Amount", "Hour_of_Day", "Log_Amount"]


class FraudScoringEngine:
    """
    Thread-safe singleton ML inference engine.

    Loads LightGBM model, RobustScaler, SHAP TreeExplainer, ordered feature names,
    and the stratified Parquet test sample once at startup.
    """

    _instance: FraudScoringEngine | None = None
    _init_lock = threading.Lock()

    def __new__(cls, *args: Any, **kwargs: Any) -> "FraudScoringEngine":
        if cls._instance is None:
            with cls._init_lock:
                if cls._instance is None:
                    cls._instance = super().__new__(cls)
                    cls._instance._initialized = False
        return cls._instance

    def __init__(self, artifacts_dir: Path | str | None = None) -> None:
        if getattr(self, "_initialized", False):
            return
        with self._init_lock:
            if getattr(self, "_initialized", False):
                return
            self.artifacts_dir = (
                Path(artifacts_dir) if artifacts_dir is not None else DEFAULT_ARTIFACTS_DIR
            )
            self.model: Any = None
            self.scaler: Any = None
            self.explainer: Any = None
            self.feature_names: list[str] = []
            self.test_sample: pd.DataFrame = pd.DataFrame()
            self._fraud_sample: pd.DataFrame = pd.DataFrame()
            self._legit_sample: pd.DataFrame = pd.DataFrame()
            self._rng = np.random.default_rng()
            self._loaded = False
            self._initialized = True

    def load_artifacts(self, force_reload: bool = False) -> None:
        """Load all serialized ML artifacts into memory once at startup."""
        if self._loaded and not force_reload:
            return

        with self._init_lock:
            if self._loaded and not force_reload:
                return

            model_path = self.artifacts_dir / "model.joblib"
            scaler_path = self.artifacts_dir / "scaler.joblib"
            explainer_path = self.artifacts_dir / "explainer.joblib"
            features_path = self.artifacts_dir / "feature_names.json"
            parquet_path = self.artifacts_dir / "test_sample.parquet"

            missing = [
                p.name
                for p in (model_path, scaler_path, explainer_path, features_path, parquet_path)
                if not p.exists()
            ]
            if missing:
                raise FileNotFoundError(
                    f"Missing required artifacts in {self.artifacts_dir}: {missing}. "
                    "Run `python backend/ml/train.py` to generate them."
                )

            logger.info("Loading SentinelPay artifacts from %s ...", self.artifacts_dir)
            self.model = joblib.load(model_path)
            self.scaler = joblib.load(scaler_path)
            self.explainer = joblib.load(explainer_path)

            with open(features_path, "r", encoding="utf-8") as f:
                self.feature_names = json.load(f)

            self.test_sample = pd.read_parquet(parquet_path, engine="pyarrow")
            if "Class" in self.test_sample.columns:
                self._fraud_sample = self.test_sample[self.test_sample["Class"] == 1].reset_index(
                    drop=True
                )
                self._legit_sample = self.test_sample[self.test_sample["Class"] == 0].reset_index(
                    drop=True
                )
            else:
                self._fraud_sample = pd.DataFrame()
                self._legit_sample = self.test_sample.copy()

            # Warm up LightGBM + SHAP TreeExplainer so first HTTP request is fast
            if not self.test_sample.empty:
                warm_row = self.test_sample.iloc[0]
                warm_tx = TransactionInput(
                    Time=float(warm_row["Time"]),
                    Amount=max(0.0, float(warm_row["Amount"])),
                    **{col: float(warm_row[col]) for col in V_COLS},
                )
                X_warm, _ = self._prepare_features(warm_tx)
                _ = self.model.predict_proba(X_warm)
                _ = self._compute_shap_vector(X_warm)

            self._loaded = True
            logger.info(
                "Artifacts loaded: %d features, %d test_sample rows (%d frauds).",
                len(self.feature_names),
                len(self.test_sample),
                len(self._fraud_sample),
            )

    def _ensure_loaded(self) -> None:
        if not self._loaded:
            self.load_artifacts()

    def _prepare_features(self, tx: TransactionInput) -> tuple[pd.DataFrame, dict[str, float]]:
        """
        Compute Hour_of_Day and Log_Amount, scale only ["Time", "Amount", "Hour_of_Day",
        "Log_Amount"], leave V1-V28 unscaled, and return the exact 32-column DataFrame
        in feature_names.json order plus raw unscaled values for SHAP display.
        """
        time_val = float(tx.Time)
        amount_val = max(0.0, float(tx.Amount))
        hour_of_day = (time_val / 3600.0) % 24.0
        log_amount = float(np.log1p(amount_val))

        raw_values: dict[str, float] = {
            "Time": time_val,
            "Amount": amount_val,
            "Hour_of_Day": hour_of_day,
            "Log_Amount": log_amount,
        }
        for col in V_COLS:
            raw_values[col] = float(getattr(tx, col))

        # Assemble single-row DataFrame in exact feature_names.json order
        X = pd.DataFrame([{fname: raw_values[fname] for fname in self.feature_names}])
        X[SCALE_COLS] = self.scaler.transform(X[SCALE_COLS])
        return X[self.feature_names], raw_values

    def _compute_shap_vector(self, X: pd.DataFrame) -> np.ndarray:
        """
        Compute positive-class local SHAP attributions, cleanly handling:
          - list output `[class_0_shap, class_1_shap]` (older SHAP / LightGBM)
          - 2D ndarray `(1, n_features)` (newer SHAP binary log-odds)
          - 3D ndarray `(1, n_features, 2)`
        """
        raw_shap = self.explainer.shap_values(X)
        if isinstance(raw_shap, list):
            arr = np.asarray(raw_shap[-1], dtype=float)
            return arr[0] if arr.ndim == 2 else arr.reshape(-1)

        arr = np.asarray(raw_shap, dtype=float)
        if arr.ndim == 3:
            return arr[0, :, -1]
        if arr.ndim == 2:
            return arr[0]
        return arr.reshape(-1)

    def score_transaction(
        self,
        tx: TransactionInput,
        actual_class: int | None = None,
    ) -> ScoringResponse:
        """Score a single transaction, compute top-3 SHAP reasons, and return latency_ms."""
        self._ensure_loaded()
        start = time.perf_counter()

        X, raw_values = self._prepare_features(tx)
        fraud_probability = float(self.model.predict_proba(X)[0][1])

        if fraud_probability < tx.step_up_threshold:
            decision: Literal["APPROVE", "FLAG_2FA", "HARD_BLOCK"] = "APPROVE"
        elif fraud_probability < tx.block_threshold:
            decision = "FLAG_2FA"
        else:
            decision = "HARD_BLOCK"

        shap_vec = self._compute_shap_vector(X)
        top_indices = np.argsort(np.abs(shap_vec))[::-1][:3]

        top_reasons: list[ShapReason] = []
        for idx in top_indices:
            feat_name = self.feature_names[int(idx)]
            impact = float(shap_vec[int(idx)])
            feat_val = float(raw_values.get(feat_name, X.iloc[0, int(idx)]))
            top_reasons.append(
                ShapReason(
                    feature=feat_name,
                    value=round(feat_val, 4),
                    shap_impact=round(impact, 4),
                    direction="INCREASES_RISK" if impact >= 0.0 else "DECREASES_RISK",
                )
            )

        latency_ms = round((time.perf_counter() - start) * 1000.0, 2)
        txn_id = f"TXN-{uuid.uuid4().hex[:10].upper()}"

        return ScoringResponse(
            transaction_id=txn_id,
            amount=round(max(0.0, float(tx.Amount)), 2),
            fraud_probability=round(fraud_probability, 6),
            decision=decision,
            latency_ms=latency_ms,
            top_reasons=top_reasons,
            actual_class=actual_class,
        )

    def sample_next_transaction(
        self,
        inject_fraud: bool = False,
        step_up_threshold: float = 0.30,
        block_threshold: float = 0.75,
    ) -> ScoringResponse:
        """
        Sample one transaction from test_sample.parquet and score it in real time.
        - inject_fraud=True : forces a Class == 1 row from test_sample.parquet.
        - inject_fraud=False: weighted realistic sampling (94% legit, 6% fraud).
        """
        self._ensure_loaded()
        if self.test_sample.empty:
            raise RuntimeError("test_sample.parquet is empty.")

        if inject_fraud:
            if self._fraud_sample.empty:
                raise ValueError("No Class == 1 fraud rows available in test_sample.parquet.")
            pick_idx = int(self._rng.integers(0, len(self._fraud_sample)))
            row = self._fraud_sample.iloc[pick_idx]
        else:
            use_fraud = (
                not self._fraud_sample.empty
                and not self._legit_sample.empty
                and float(self._rng.random()) < 0.06
            )
            pool = self._fraud_sample if use_fraud else (
                self._legit_sample if not self._legit_sample.empty else self.test_sample
            )
            pick_idx = int(self._rng.integers(0, len(pool)))
            row = pool.iloc[pick_idx]

        actual_class = int(row["Class"]) if "Class" in row and not math.isnan(row["Class"]) else None
        tx = TransactionInput(
            Time=float(row["Time"]),
            Amount=max(0.0, float(row["Amount"])),
            step_up_threshold=step_up_threshold,
            block_threshold=block_threshold,
            **{col: float(row[col]) for col in V_COLS},
        )
        return self.score_transaction(tx, actual_class=actual_class)

    def get_health(self) -> HealthResponse:
        """Return model readiness and loaded artifact diagnostics."""
        readiness = ArtifactReadiness(
            model=self.model is not None,
            scaler=self.scaler is not None,
            explainer=self.explainer is not None,
            feature_names=len(self.feature_names) == 32,
            test_sample=not self.test_sample.empty,
        )
        all_ready = (
            self._loaded
            and readiness.model
            and readiness.scaler
            and readiness.explainer
            and readiness.feature_names
            and readiness.test_sample
        )
        return HealthResponse(
            status="healthy" if all_ready else "degraded",
            model_loaded=self._loaded,
            feature_count=len(self.feature_names),
            test_sample_rows=int(len(self.test_sample)),
            test_sample_frauds=int(len(self._fraud_sample)),
            currency="INR",
            artifacts=readiness,
        )


scoring_engine = FraudScoringEngine()

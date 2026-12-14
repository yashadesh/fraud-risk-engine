"""Pydantic request and response schemas for the SentinelPay inference microservice."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, model_validator


class TransactionInput(BaseModel):
    """Input transaction payload containing raw ULB features and decision thresholds."""

    Time: float = Field(..., description="Seconds elapsed since first transaction")
    V1: float
    V2: float
    V3: float
    V4: float
    V5: float
    V6: float
    V7: float
    V8: float
    V9: float
    V10: float
    V11: float
    V12: float
    V13: float
    V14: float
    V15: float
    V16: float
    V17: float
    V18: float
    V19: float
    V20: float
    V21: float
    V22: float
    V23: float
    V24: float
    V25: float
    V26: float
    V27: float
    V28: float
    Amount: float = Field(..., ge=0.0, description="Transaction amount (INR ₹)")
    step_up_threshold: float = Field(
        default=0.30,
        gt=0.0,
        lt=1.0,
        description="Probability threshold for FLAG_2FA step-up authentication",
    )
    block_threshold: float = Field(
        default=0.75,
        gt=0.0,
        lt=1.0,
        description="Probability threshold for HARD_BLOCK decision",
    )

    @model_validator(mode="after")
    def validate_thresholds(self) -> "TransactionInput":
        if self.step_up_threshold >= self.block_threshold:
            raise ValueError(
                f"step_up_threshold ({self.step_up_threshold}) must be strictly less than "
                f"block_threshold ({self.block_threshold})."
            )
        return self


class ShapReason(BaseModel):
    """Single local SHAP feature attribution contributing to the fraud score."""

    feature: str
    value: float
    shap_impact: float
    direction: Literal["INCREASES_RISK", "DECREASES_RISK"]


class ScoringResponse(BaseModel):
    """Real-time scoring decision, latency telemetry, and top-3 SHAP explanations."""

    transaction_id: str
    amount: float
    fraud_probability: float
    decision: Literal["APPROVE", "FLAG_2FA", "HARD_BLOCK"]
    latency_ms: float
    top_reasons: list[ShapReason]
    actual_class: int | None = None


class ArtifactReadiness(BaseModel):
    """Readiness flags for each serialized ML artifact."""

    model: bool
    scaler: bool
    explainer: bool
    feature_names: bool
    test_sample: bool


class HealthResponse(BaseModel):
    """Health and readiness telemetry for the FastAPI inference service."""

    status: Literal["healthy", "degraded"]
    model_loaded: bool
    feature_count: int
    test_sample_rows: int
    test_sample_frauds: int
    currency: str
    artifacts: ArtifactReadiness

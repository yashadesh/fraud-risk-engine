"""FastAPI real-time fraud inference microservice entry point."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from .engine import scoring_engine
from .schemas import HealthResponse, ScoringResponse, TransactionInput

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("sentinelpay.app.main")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Load ML artifacts once into the singleton FraudScoringEngine on startup."""
    scoring_engine.load_artifacts()
    logger.info("SentinelPay inference microservice is ready.")
    yield


app = FastAPI(
    title="SentinelPay Real-Time Fraud Inference Microservice",
    version="1.0.0",
    description="Low-latency LightGBM + SHAP credit card fraud scoring microservice.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", response_model=HealthResponse, tags=["System"])
async def health_check() -> HealthResponse:
    """Return model status and serialized artifact readiness."""
    return scoring_engine.get_health()


@app.post("/api/v1/score", response_model=ScoringResponse, tags=["Inference"])
async def score_transaction(payload: TransactionInput) -> ScoringResponse:
    """Score a custom transaction payload and return top-3 SHAP explanations."""
    try:
        return scoring_engine.score_transaction(payload)
    except Exception as exc:
        logger.exception("Failed to score transaction")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/v1/stream/next", response_model=ScoringResponse, tags=["Streaming"])
async def stream_next_transaction(
    inject_fraud: bool = Query(
        default=False,
        description="If true, sample a confirmed fraud transaction (Class == 1)",
    ),
    step_up_threshold: float = Query(
        default=0.30,
        gt=0.0,
        lt=1.0,
        description="Probability threshold for FLAG_2FA",
    ),
    block_threshold: float = Query(
        default=0.75,
        gt=0.0,
        lt=1.0,
        description="Probability threshold for HARD_BLOCK",
    ),
) -> ScoringResponse:
    """Sample one row from test_sample.parquet and return real-time score + SHAP."""
    if step_up_threshold >= block_threshold:
        raise HTTPException(
            status_code=422,
            detail=(
                f"step_up_threshold ({step_up_threshold}) must be strictly less than "
                f"block_threshold ({block_threshold})."
            ),
        )
    try:
        return scoring_engine.sample_next_transaction(
            inject_fraud=inject_fraud,
            step_up_threshold=step_up_threshold,
            block_threshold=block_threshold,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Failed to sample/score next stream transaction")
        raise HTTPException(status_code=500, detail=str(exc)) from exc

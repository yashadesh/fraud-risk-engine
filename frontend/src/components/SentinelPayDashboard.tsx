"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, ShieldAlert } from "lucide-react";
import {
  fetchHealth,
  formatCurrency,
  getStreamUrl,
  injectFraudAttack,
  recalculateThresholds,
} from "@/lib/api";
import type {
  HealthResponse,
  PsiStatus,
  RecalculateResponse,
  RetrainResponse,
  ScoredTransaction,
  StreamSpeed,
} from "@/types/fraud";
import { CommandHeader } from "./CommandHeader";
import { DatasetStudioModal } from "./DatasetStudioModal";
import { InspectorDrawer } from "./InspectorDrawer";
import { KpiTelemetryCards } from "./KpiTelemetryCards";
import { LiveRiskPulseChart } from "./LiveRiskPulseChart";
import { LiveTransactionTape } from "./LiveTransactionTape";
import { ThresholdSimulator } from "./ThresholdSimulator";

const MAX_TAPE_ROWS = 120;

export function SentinelPayDashboard() {
  // Threshold policy state
  const [t2fa, setT2fa] = useState<number>(0.35);
  const [tBlock, setTBlock] = useState<number>(0.75);

  // Stream controls & hot-reload model version
  const [isStreaming, setIsStreaming] = useState<boolean>(true);
  const [speed, setSpeed] = useState<StreamSpeed>(1);
  const [modelVersion, setModelVersion] = useState<number>(1);
  const [connectionState, setConnectionState] = useState<
    "connected" | "paused" | "connecting" | "error"
  >("connecting");

  // Live scored transactions & latency buffer
  const [transactions, setTransactions] = useState<ScoredTransaction[]>([]);
  const [latencies, setLatencies] = useState<number[]>([]);
  const [totalProcessedLive, setTotalProcessedLive] = useState<number>(0);

  // Drift & velocity telemetry
  const [psiDrift, setPsiDrift] = useState<number>(0);
  const [psiStatus, setPsiStatus] = useState<PsiStatus>("Healthy");
  const [psiByFeature, setPsiByFeature] = useState<Record<string, number>>({
    V14: 0,
    V17: 0,
    V12: 0,
    Amount: 0,
  });
  const [velocity1m, setVelocity1m] = useState<number>(0);

  // Health & financial simulation
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [simulation, setSimulation] = useState<RecalculateResponse | null>(null);
  const [isRecalculating, setIsRecalculating] = useState<boolean>(false);

  // Fraud attack injection & toast banners
  const [isInjecting, setIsInjecting] = useState<boolean>(false);
  const [attackBanner, setAttackBanner] = useState<ScoredTransaction | null>(null);
  const [reloadBanner, setReloadBanner] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  // Drawers & Modals
  const [selectedTxn, setSelectedTxn] = useState<ScoredTransaction | null>(null);
  const [isDatasetStudioOpen, setIsDatasetStudioOpen] = useState<boolean>(false);

  const eventSourceRef = useRef<EventSource | null>(null);
  const recalcTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fetch health on mount & whenever modelVersion changes
  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((data) => {
        if (!active) return;
        setHealth(data);
        setPsiDrift(data.psi_drift);
        setPsiStatus(data.psi_status);
        setPsiByFeature(data.psi_by_feature);
        setVelocity1m(data.velocity_1m);
        setApiError(null);
      })
      .catch(() => {
        if (!active) return;
        setApiError(
          "Cannot reach SentinelPay FastAPI engine at http://localhost:8000. Start the backend server to enable live scoring."
        );
      });
    return () => {
      active = false;
    };
  }, [modelVersion]);

  // Recalculate 600-transaction holdout buffer whenever thresholds or modelVersion change
  useEffect(() => {
    if (recalcTimerRef.current) clearTimeout(recalcTimerRef.current);
    setIsRecalculating(true);

    recalcTimerRef.current = setTimeout(() => {
      recalculateThresholds(t2fa, tBlock)
        .then((res) => {
          setSimulation(res);
          setApiError(null);
        })
        .catch(() => {
          setApiError(
            "Unable to recalculate threshold metrics from FastAPI backend."
          );
        })
        .finally(() => {
          setIsRecalculating(false);
        });
    }, 90);

    return () => {
      if (recalcTimerRef.current) clearTimeout(recalcTimerRef.current);
    };
  }, [t2fa, tBlock, modelVersion]);

  const ingestTransaction = useCallback((txn: ScoredTransaction) => {
    setTransactions((prev) => [txn, ...prev].slice(0, MAX_TAPE_ROWS));
    setLatencies((prev) => [txn.latency_ms, ...prev].slice(0, 100));
    setTotalProcessedLive((c) => c + 1);
    setVelocity1m(txn.velocity_1m);
    setPsiDrift(txn.psi_drift);
    setPsiStatus(txn.psi_status);
    setPsiByFeature(txn.psi_by_feature);
  }, []);

  // Live SSE connection to /api/stream
  useEffect(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }

    if (!isStreaming) {
      setConnectionState("paused");
      return;
    }

    setConnectionState("connecting");
    const url = getStreamUrl(speed, t2fa, tBlock, modelVersion);
    const es = new EventSource(url);
    eventSourceRef.current = es;

    es.onopen = () => {
      setConnectionState("connected");
      setApiError(null);
    };

    es.onmessage = (event) => {
      try {
        const parsed: ScoredTransaction = JSON.parse(event.data);
        setConnectionState("connected");
        ingestTransaction(parsed);
      } catch (err) {
        console.error("Failed to parse SSE payload:", err);
      }
    };

    es.onerror = () => {
      setConnectionState("error");
    };

    return () => {
      es.close();
      if (eventSourceRef.current === es) {
        eventSourceRef.current = null;
      }
    };
  }, [isStreaming, speed, t2fa, tBlock, modelVersion, ingestTransaction]);

  const handleSimulateFraud = async () => {
    setIsInjecting(true);
    try {
      const fraudTxn = await injectFraudAttack(t2fa, tBlock);
      ingestTransaction(fraudTxn);
      setAttackBanner(fraudTxn);
      setApiError(null);

      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = setTimeout(() => {
        setAttackBanner(null);
      }, 7500);
    } catch {
      setApiError(
        "Failed to inject fraud attack. Ensure FastAPI is running on port 8000."
      );
    } finally {
      setIsInjecting(false);
    }
  };

  const handleModelReloaded = (res: RetrainResponse) => {
    setTransactions([]);
    setLatencies([]);
    setTotalProcessedLive(0);
    setSelectedTxn(null);
    setModelVersion(res.model_version);
    setReloadBanner(
      `Hot-reloaded ${res.summary.dataset_source} (${res.summary.total_rows.toLocaleString()} rows · ROC-AUC ${(res.summary.metrics.roc_auc ?? 0).toFixed(4)})`
    );
    setTimeout(() => setReloadBanner(null), 8000);
  };

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    };
  }, []);

  const { avgLatencyMs, p95LatencyMs } = useMemo(() => {
    if (latencies.length === 0) return { avgLatencyMs: 0, p95LatencyMs: 0 };
    const sum = latencies.reduce((acc, v) => acc + v, 0);
    const sorted = [...latencies].sort((a, b) => a - b);
    const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
    return {
      avgLatencyMs: sum / latencies.length,
      p95LatencyMs: sorted[p95Idx],
    };
  }, [latencies]);

  return (
    <div className="sentinel-bg flex min-h-screen flex-col">
      {/* 1. Command Header */}
      <CommandHeader
        isStreaming={isStreaming}
        onToggleStream={() => setIsStreaming((v) => !v)}
        speed={speed}
        onChangeSpeed={setSpeed}
        psiDrift={psiDrift}
        psiStatus={psiStatus}
        psiByFeature={psiByFeature}
        onSimulateFraud={handleSimulateFraud}
        isInjecting={isInjecting}
        connectionState={connectionState}
        datasetSource={health?.dataset_source}
        totalRows={health?.total_rows}
        onOpenDatasetStudio={() => setIsDatasetStudioOpen(true)}
      />

      <main className="mx-auto flex w-full max-w-[1640px] flex-1 flex-col gap-4 px-4 py-4 sm:px-6">
        {/* Connection Error Banner */}
        {apiError ? (
          <div className="animate-fade-up flex items-center gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{apiError}</span>
          </div>
        ) : null}

        {/* Model Hot-Reload Notification */}
        {reloadBanner ? (
          <div className="animate-fade-up flex items-center justify-between gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-950/45 px-4 py-2.5 text-xs text-emerald-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span className="font-mono-num">{reloadBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setReloadBanner(null)}
              className="text-emerald-300/80 hover:text-emerald-100"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* Live Fraud Attack Intercept Notification */}
        {attackBanner ? (
          <div
            id="fraud-attack-banner"
            className="animate-fade-up flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/45 bg-rose-950/50 px-4 py-2.5 text-xs shadow-[0_0_24px_-6px_rgba(244,63,94,0.45)]"
          >
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
              <span className="font-semibold text-rose-200">
                FRAUD ATTACK INJECTED:
              </span>
              <span className="font-mono-num text-slate-100">
                {attackBanner.transaction_id} · {formatCurrency(attackBanner.amount)} · Risk{" "}
                {(attackBanner.risk_score * 100).toFixed(1)}% ·{" "}
                <strong className="text-rose-300">{attackBanner.decision}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedTxn(attackBanner)}
              className="font-mono-num rounded-md border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/30"
            >
              Inspect SHAP →
            </button>
          </div>
        ) : null}

        {/* 2. 4 KPI Telemetry Cards */}
        <KpiTelemetryCards
          simulation={simulation}
          avgLatencyMs={avgLatencyMs}
          p95LatencyMs={p95LatencyMs}
          velocity1m={velocity1m}
          totalProcessedLive={totalProcessedLive}
        />

        {/* 2.5 Live Risk Signal Pulse & PSI Telemetry Strip */}
        <LiveRiskPulseChart
          transactions={transactions}
          t2fa={t2fa}
          tBlock={tBlock}
          psiDrift={psiDrift}
          psiStatus={psiStatus}
          psiByFeature={psiByFeature}
          onSelectTransaction={setSelectedTxn}
        />

        {/* 3 & 4. Main Workspace Split: Left 65% Live Tape | Right 35% Simulator */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]">
          <div>
            <LiveTransactionTape
              transactions={transactions}
              selectedId={selectedTxn?.transaction_id ?? null}
              onSelectTransaction={setSelectedTxn}
              t2fa={t2fa}
              tBlock={tBlock}
              velocity1m={velocity1m}
            />
          </div>
          <div>
            <ThresholdSimulator
              t2fa={t2fa}
              tBlock={tBlock}
              onChangeT2fa={setT2fa}
              onChangeTBlock={setTBlock}
              onResetDefaults={() => {
                setT2fa(0.35);
                setTBlock(0.75);
              }}
              simulation={simulation}
              isLoading={isRecalculating}
            />
          </div>
        </section>
      </main>

      {/* 5. Slide-Over SHAP & What-If Inspector Drawer */}
      <InspectorDrawer
        transaction={selectedTxn}
        onClose={() => setSelectedTxn(null)}
        t2fa={t2fa}
        tBlock={tBlock}
      />

      {/* 6. Dataset & CSV Integration Studio Modal */}
      <DatasetStudioModal
        isOpen={isDatasetStudioOpen}
        onClose={() => setIsDatasetStudioOpen(false)}
        onModelReloaded={handleModelReloaded}
      />
    </div>
  );
}

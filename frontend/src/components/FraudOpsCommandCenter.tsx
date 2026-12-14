"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ShieldAlert, X } from "lucide-react";
import {
  fetchMicroserviceHealth,
  fetchNextStreamTransaction,
  formatMoney,
} from "@/lib/microservice";
import { cardMetaForTransaction, geoForTransaction } from "@/lib/visuals";
import type {
  CurrencyCode,
  FeedTransaction,
  MicroserviceHealth,
} from "@/types/command-center";
import { ControlPanel } from "./ControlPanel";
import { OpsHeaderBar } from "./OpsHeaderBar";
import { ShapInspector } from "./ShapInspector";
import { ThreatIntelStrip } from "./ThreatIntelStrip";
import { TransactionFeed } from "./TransactionFeed";

const MAX_FEED_ITEMS = 120;
const POLL_INTERVAL_MS = 1500;

export function FraudOpsCommandCenter() {
  // Dynamic policy threshold sliders (defaults: 0.30 / 0.75)
  const [stepUpThreshold, setStepUpThreshold] = useState<number>(0.3);
  const [blockThreshold, setBlockThreshold] = useState<number>(0.75);

  // Stream & UI state
  const [isStreaming, setIsStreaming] = useState<boolean>(true);
  const [isSimulatingFraud, setIsSimulatingFraud] = useState<boolean>(false);
  const [currency, setCurrency] = useState<CurrencyCode>("INR");
  const [interceptAlert, setInterceptAlert] = useState<FeedTransaction | null>(null);

  // Data state
  const [health, setHealth] = useState<MicroserviceHealth | null>(null);
  const [transactions, setTransactions] = useState<FeedTransaction[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  // Keep latest thresholds in refs so the 1.5s interval always passes live slider values
  const stepUpRef = useRef<number>(stepUpThreshold);
  const blockRef = useRef<number>(blockThreshold);
  const inFlightRef = useRef<boolean>(false);

  useEffect(() => {
    stepUpRef.current = stepUpThreshold;
  }, [stepUpThreshold]);

  useEffect(() => {
    blockRef.current = blockThreshold;
  }, [blockThreshold]);

  // Auto-dismiss live intercept alert after 6 seconds
  useEffect(() => {
    if (!interceptAlert) return;
    const timer = setTimeout(() => {
      setInterceptAlert(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [interceptAlert]);

  // Initial health check
  useEffect(() => {
    let active = true;
    fetchMicroserviceHealth()
      .then((data) => {
        if (!active) return;
        setHealth(data);
        setApiError(null);
      })
      .catch(() => {
        if (!active) return;
        setApiError(
          "Cannot reach SentinelPay FastAPI microservice at http://localhost:8000. Start `backend.app.main:app` on port 8000."
        );
      });
    return () => {
      active = false;
    };
  }, []);

  // Poll one transaction from GET /api/v1/stream/next
  const pullTransaction = useCallback(async (injectFraud: boolean) => {
    if (!injectFraud && inFlightRef.current) return;
    if (!injectFraud) inFlightRef.current = true;
    const tStep = stepUpRef.current;
    const tBlock = blockRef.current;

    try {
      const scored = await fetchNextStreamTransaction({
        injectFraud,
        stepUpThreshold: tStep,
        blockThreshold: tBlock,
      });
      const entry: FeedTransaction = {
        ...scored,
        receivedAt: new Date().toISOString(),
        isSimulatedAttack: injectFraud,
        stepUpThresholdAtScore: tStep,
        blockThresholdAtScore: tBlock,
      };
      setTransactions((prev) => [entry, ...prev].slice(0, MAX_FEED_ITEMS));
      setApiError(null);

      if (injectFraud || entry.decision === "HARD_BLOCK") {
        setInterceptAlert(entry);
      }

      // Auto-select simulated fraud attacks or the first transaction arriving in the feed
      setSelectedId((prevSelected) =>
        injectFraud || prevSelected === null ? entry.transaction_id : prevSelected
      );
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : "Failed to poll /api/v1/stream/next on port 8000."
      );
    } finally {
      if (!injectFraud) inFlightRef.current = false;
    }
  }, []);

  // 1.5-second live polling loop when streaming is active
  useEffect(() => {
    if (!isStreaming) return;

    pullTransaction(false);

    const timer = setInterval(() => {
      pullTransaction(false);
    }, POLL_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [isStreaming, pullTransaction]);

  const handleSimulateFraud = async () => {
    setIsSimulatingFraud(true);
    try {
      await pullTransaction(true);
    } finally {
      setIsSimulatingFraud(false);
    }
  };

  // Compute live header telemetry from session transactions
  const telemetry = useMemo(() => {
    let latencySum = 0;
    let approved = 0;
    let flag2fa = 0;
    let blocked = 0;
    let seenFrauds = 0;
    let caughtFrauds = 0;

    for (const tx of transactions) {
      latencySum += tx.latency_ms;
      if (tx.decision === "APPROVE") approved++;
      else if (tx.decision === "FLAG_2FA") flag2fa++;
      else blocked++;

      if (tx.actual_class === 1) {
        seenFrauds++;
        if (tx.decision !== "APPROVE") caughtFrauds++;
      }
    }

    const total = transactions.length;
    const avgLatencyMs = total > 0 ? latencySum / total : 0;
    const catchRatePct =
      seenFrauds > 0 ? (caughtFrauds / seenFrauds) * 100.0 : null;

    return {
      avgLatencyMs,
      total,
      approved,
      flag2fa,
      blocked,
      seenFrauds,
      caughtFrauds,
      catchRatePct,
    };
  }, [transactions]);

  const selectedTransaction = useMemo(
    () => transactions.find((t) => t.transaction_id === selectedId) ?? null,
    [transactions, selectedId]
  );

  const alertCard = interceptAlert ? cardMetaForTransaction(interceptAlert) : null;
  const alertGeo = interceptAlert ? geoForTransaction(interceptAlert) : null;

  return (
    <div className="sentinel-bg flex min-h-screen flex-col">
      {/* Top Header Bar */}
      <OpsHeaderBar
        isStreaming={isStreaming}
        health={health}
        avgLatencyMs={telemetry.avgLatencyMs}
        totalScored={telemetry.total}
        blockedCount={telemetry.blocked}
        flag2faCount={telemetry.flag2fa}
        catchRatePct={telemetry.catchRatePct}
        caughtFrauds={telemetry.caughtFrauds}
        seenFrauds={telemetry.seenFrauds}
        currency={currency}
        onChangeCurrency={setCurrency}
      />

      <main className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-3.5 px-4 py-3.5 sm:px-6">
        {apiError ? (
          <div className="animate-fade-up flex items-center gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{apiError}</span>
          </div>
        ) : null}

        {/* Animated Live Fraud Intercept Banner */}
        {interceptAlert && alertCard && alertGeo ? (
          <div
            id="fraud-intercept-toast"
            className="animate-alert-banner flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/45 bg-gradient-to-r from-rose-950/85 via-slate-900/90 to-slate-900/85 px-4 py-2 text-xs shadow-attack-glow"
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/50 bg-rose-500/20 px-2 py-0.5 font-mono-num text-[10px] font-bold uppercase tracking-wider text-rose-200">
                <ShieldAlert className="h-3 w-3 text-rose-400" />
                {interceptAlert.decision === "HARD_BLOCK"
                  ? "Threat Blocked"
                  : "Attack Vector Detected"}
              </span>
              <span className="font-mono-num text-slate-200">
                <strong className="text-white">{interceptAlert.transaction_id}</strong>
                {" · "}
                {alertCard.network} ••{alertCard.last4} ({alertGeo.city},{" "}
                {alertGeo.country}) ·{" "}
                <strong className="text-rose-300">
                  {(interceptAlert.fraud_probability * 100).toFixed(1)}% risk
                </strong>{" "}
                · {formatMoney(interceptAlert.amount, currency)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                id="inspect-alert-btn"
                type="button"
                onClick={() => setSelectedId(interceptAlert.transaction_id)}
                className="rounded-md border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/25"
              >
                Inspect Card
              </button>
              <button
                id="dismiss-alert-btn"
                type="button"
                onClick={() => setInterceptAlert(null)}
                aria-label="Dismiss fraud alert"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Top Global Acquiring Threat Radar + Live Risk Velocity Chart */}
        <ThreatIntelStrip
          transactions={transactions}
          selectedId={selectedId}
          onSelectTransaction={(tx) => setSelectedId(tx.transaction_id)}
          stepUpThreshold={stepUpThreshold}
          blockThreshold={blockThreshold}
          currency={currency}
          isStreaming={isStreaming}
        />

        {/* 3-Column Fraud Operations Command Center */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[290px_minmax(0,1fr)_405px]">
          {/* Left Column: Control Panel */}
          <div>
            <ControlPanel
              isStreaming={isStreaming}
              onToggleStream={() => setIsStreaming((v) => !v)}
              onSimulateFraud={handleSimulateFraud}
              isSimulatingFraud={isSimulatingFraud}
              stepUpThreshold={stepUpThreshold}
              blockThreshold={blockThreshold}
              onChangeStepUp={setStepUpThreshold}
              onChangeBlock={setBlockThreshold}
              onResetThresholds={() => {
                setStepUpThreshold(0.3);
                setBlockThreshold(0.75);
              }}
              approvedCount={telemetry.approved}
              flag2faCount={telemetry.flag2fa}
              blockedCount={telemetry.blocked}
              health={health}
            />
          </div>

          {/* Center Column: Live Transaction Feed */}
          <div className="min-w-0">
            <TransactionFeed
              transactions={transactions}
              selectedId={selectedId}
              onSelectTransaction={(tx) => setSelectedId(tx.transaction_id)}
              onClearFeed={() => {
                setTransactions([]);
                setSelectedId(null);
                setInterceptAlert(null);
              }}
              stepUpThreshold={stepUpThreshold}
              blockThreshold={blockThreshold}
              currency={currency}
              isStreaming={isStreaming}
            />
          </div>

          {/* Right Column: Card & SHAP Explainability Inspector */}
          <div className="min-w-0">
            <ShapInspector
              transaction={selectedTransaction}
              currency={currency}
            />
          </div>
        </div>
      </main>
    </div>
  );
}

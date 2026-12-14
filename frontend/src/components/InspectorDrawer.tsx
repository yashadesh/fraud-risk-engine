"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  FlaskConical,
  RotateCcw,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency, scoreTransaction } from "@/lib/api";
import type { DecisionType, ScoredTransaction } from "@/types/fraud";

interface InspectorDrawerProps {
  transaction: ScoredTransaction | null;
  onClose: () => void;
  t2fa: number;
  tBlock: number;
}

const DECISION_BADGE: Record<DecisionType, string> = {
  APPROVED: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
  STEP_UP_2FA: "border-amber-500/35 bg-amber-500/15 text-amber-300",
  BLOCKED: "border-rose-500/40 bg-rose-500/15 text-rose-300",
};

interface ShapTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: {
      feature: string;
      shap_value: number;
      raw_value: number;
      direction: string;
    };
  }>;
}

function ShapTooltip({ active, payload }: ShapTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="glass-card rounded-lg px-3 py-2 text-xs">
      <div className="font-mono-num font-semibold text-slate-100">
        {item.feature}
      </div>
      <div className="mt-1 space-y-0.5 text-[11px]">
        <div className="flex justify-between gap-4">
          <span className="text-slate-400">SHAP Impact</span>
          <span
            className={`font-mono-num font-semibold ${
              item.shap_value >= 0 ? "text-rose-400" : "text-emerald-400"
            }`}
          >
            {item.shap_value >= 0 ? "+" : ""}
            {item.shap_value.toFixed(4)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-400">Raw Feature</span>
          <span className="font-mono-num text-slate-200">
            {item.raw_value.toFixed(3)}
          </span>
        </div>
      </div>
    </div>
  );
}

function RadialRiskGauge({
  score,
  decision,
}: {
  score: number;
  decision: DecisionType;
}) {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, score));
  const dashOffset = circumference * (1 - clamped);
  const strokeColor =
    decision === "BLOCKED"
      ? "#F43F5E"
      : decision === "STEP_UP_2FA"
      ? "#F59E0B"
      : "#10B981";

  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          stroke="rgba(30, 41, 59, 0.9)"
          strokeWidth="7"
        />
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{
            transition: "stroke-dashoffset 420ms cubic-bezier(0.22, 1, 0.36, 1), stroke 250ms ease",
            filter: `drop-shadow(0 0 8px ${strokeColor}66)`,
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono-num text-sm font-bold text-slate-100">
          {(clamped * 100).toFixed(0)}%
        </span>
        <span className="text-[9px] font-medium uppercase tracking-wider text-slate-400">
          Risk
        </span>
      </div>
    </div>
  );
}

const WHATIF_PRESETS = [
  {
    id: "preset-takeover",
    label: "Account Takeover",
    amount: 165000,
    v14: -7.5,
    v17: -6.8,
  },
  {
    id: "preset-cardtest",
    label: "Card Test (₹500)",
    amount: 500,
    v14: -4.2,
    v17: -3.5,
  },
  {
    id: "preset-safe",
    label: "Normalize Safe",
    amount: 3500,
    v14: 1.2,
    v17: 1.4,
  },
];

export function InspectorDrawer({
  transaction,
  onClose,
  t2fa,
  tBlock,
}: InspectorDrawerProps) {
  const [amountVal, setAmountVal] = useState<number>(0);
  const [v14Val, setV14Val] = useState<number>(0);
  const [v17Val, setV17Val] = useState<number>(0);
  const [whatIfResult, setWhatIfResult] = useState<ScoredTransaction | null>(null);
  const [isScoring, setIsScoring] = useState(false);
  const [isModified, setIsModified] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeqRef = useRef<number>(0);

  useEffect(() => {
    if (!transaction) return;
    setAmountVal(Number((transaction.features.Amount ?? transaction.amount).toFixed(2)));
    setV14Val(Number((transaction.features.V14 ?? 0).toFixed(2)));
    setV17Val(Number((transaction.features.V17 ?? 0).toFixed(2)));
    setWhatIfResult(null);
    setIsModified(false);
    setIsScoring(false);
  }, [transaction]);

  useEffect(() => {
    if (!transaction) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [transaction, onClose]);

  const triggerWhatIfScore = (nextAmount: number, nextV14: number, nextV17: number) => {
    if (!transaction) return;
    setIsModified(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(async () => {
      const seq = ++requestSeqRef.current;
      setIsScoring(true);
      try {
        const updatedFeatures: Record<string, number> = {
          ...transaction.features,
          Amount: nextAmount,
          V14: nextV14,
          V17: nextV17,
        };
        const scored = await scoreTransaction({
          transaction_id: `${transaction.transaction_id}-SIM`,
          features: updatedFeatures,
          t_2fa: t2fa,
          t_block: tBlock,
          record_telemetry: false,
        });
        if (seq === requestSeqRef.current) {
          setWhatIfResult(scored);
        }
      } catch (err) {
        console.error("What-If scoring error:", err);
      } finally {
        if (seq === requestSeqRef.current) {
          setIsScoring(false);
        }
      }
    }, 100);
  };

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  if (!transaction) return null;

  const activeTxn = whatIfResult ?? transaction;
  const scoreDelta = whatIfResult
    ? whatIfResult.risk_score - transaction.risk_score
    : 0;

  const shapData = activeTxn.top_shap_features.map((item) => ({
    ...item,
    absVal: Math.abs(item.shap_value),
  }));

  const maxAbsShap = Math.max(
    0.5,
    ...shapData.map((d) => Math.abs(d.shap_value))
  );
  const domainBound = Number((maxAbsShap * 1.2).toFixed(2));

  const handleReset = () => {
    setAmountVal(Number((transaction.features.Amount ?? transaction.amount).toFixed(2)));
    setV14Val(Number((transaction.features.V14 ?? 0).toFixed(2)));
    setV17Val(Number((transaction.features.V17 ?? 0).toFixed(2)));
    setWhatIfResult(null);
    setIsModified(false);
  };

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Transaction SHAP and What-If Inspector"
    >
      <aside
        id="inspector-drawer"
        onClick={(e) => e.stopPropagation()}
        className="animate-drawer-in flex h-full w-full max-w-[550px] flex-col border-l border-sky-500/25 bg-[#070C1C] shadow-2xl"
      >
        {/* Drawer Header */}
        <div className="flex items-start justify-between border-b border-sky-500/15 px-5 py-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="font-mono-num text-base font-bold text-slate-50">
                {transaction.transaction_id}
              </h2>
              <span
                className={`font-mono-num rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition-colors ${
                  DECISION_BADGE[activeTxn.decision]
                }`}
              >
                {activeTxn.decision}
              </span>
              {isModified ? (
                <span className="rounded border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-300">
                  What-If Live
                </span>
              ) : null}
            </div>
            <p className="mt-1 font-mono-num text-xs text-slate-400">
              {formatCurrency(activeTxn.amount)} · Inference{" "}
              <span className="text-sky-300">{activeTxn.latency_ms.toFixed(2)}ms</span>{" "}
              · {activeTxn.financial_impact.label}
            </p>
          </div>

          <button
            type="button"
            id="close-drawer-btn"
            onClick={onClose}
            className="rounded-lg border border-slate-700/80 bg-slate-900/80 p-1.5 text-slate-400 transition-colors hover:border-sky-500/35 hover:text-slate-100"
            aria-label="Close Inspector"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Risk Score Comparison Card with Animated Radial Gauge */}
          <div className="glass-card rounded-xl p-4">
            <div className="flex items-center gap-4">
              <RadialRiskGauge
                score={activeTxn.risk_score}
                decision={activeTxn.decision}
              />

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Fraud Risk Probability
                  </span>
                  {isScoring ? (
                    <span className="font-mono-num text-[11px] text-sky-400 animate-pulse">
                      Scoring...
                    </span>
                  ) : isModified && whatIfResult ? (
                    <span
                      className={`font-mono-num rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                        scoreDelta > 0.001
                          ? "bg-rose-500/15 text-rose-300"
                          : scoreDelta < -0.001
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-slate-800 text-slate-300"
                      }`}
                    >
                      {scoreDelta >= 0 ? "+" : ""}
                      {(scoreDelta * 100).toFixed(1)} pts
                    </span>
                  ) : null}
                </div>

                <div className="mt-1 flex items-baseline gap-2">
                  <span
                    id="drawer-risk-score"
                    className={`font-mono-num text-3xl font-bold transition-colors ${
                      activeTxn.decision === "BLOCKED"
                        ? "text-rose-400"
                        : activeTxn.decision === "STEP_UP_2FA"
                        ? "text-amber-300"
                        : "text-emerald-400"
                    }`}
                  >
                    {(activeTxn.risk_score * 100).toFixed(2)}%
                  </span>
                  <span className="font-mono-num text-xs text-slate-400">
                    ({activeTxn.risk_score.toFixed(4)})
                  </span>
                </div>

                {isModified ? (
                  <p className="mt-0.5 font-mono-num text-[11px] text-slate-400">
                    Original: {(transaction.risk_score * 100).toFixed(2)}% ({transaction.decision})
                  </p>
                ) : (
                  <p className="mt-0.5 font-mono-num text-[11px] text-slate-400">
                    Policy: 2FA ≥ {t2fa.toFixed(2)} · Block ≥ {tBlock.toFixed(2)}
                  </p>
                )}

                <div className="relative mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      activeTxn.decision === "BLOCKED"
                        ? "bg-rose-500"
                        : activeTxn.decision === "STEP_UP_2FA"
                        ? "bg-amber-500"
                        : "bg-emerald-500"
                    }`}
                    style={{ width: `${Math.max(2, activeTxn.risk_score * 100)}%` }}
                  />
                  <div
                    className="absolute inset-y-0 w-0.5 bg-amber-300"
                    style={{ left: `${t2fa * 100}%` }}
                  />
                  <div
                    className="absolute inset-y-0 w-0.5 bg-rose-300"
                    style={{ left: `${tBlock * 100}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Section A: SHAP Feature Attribution Bar Chart */}
          <div className="glass-card rounded-xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-sky-400" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  SHAP Feature Attribution (Top 5)
                </h3>
              </div>
              <span className="font-mono-num text-[11px] text-slate-400">
                Base {activeTxn.base_value.toFixed(2)}
              </span>
            </div>

            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={shapData}
                  layout="vertical"
                  margin={{ top: 4, right: 18, left: 6, bottom: 4 }}
                >
                  <CartesianGrid
                    stroke="rgba(148, 163, 184, 0.1)"
                    strokeDasharray="3 3"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    domain={[-domainBound, domainBound]}
                    tick={{
                      fill: "#94A3B8",
                      fontSize: 10,
                      fontFamily: "var(--font-jetbrains-mono)",
                    }}
                    axisLine={{ stroke: "rgba(56, 189, 248, 0.2)" }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="feature"
                    width={62}
                    tick={{
                      fill: "#E2E8F0",
                      fontSize: 11,
                      fontFamily: "var(--font-jetbrains-mono)",
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={<ShapTooltip />}
                    cursor={{ fill: "rgba(56, 189, 248, 0.08)" }}
                  />
                  <ReferenceLine
                    x={0}
                    stroke="rgba(148, 163, 184, 0.45)"
                    strokeWidth={1.2}
                  />
                  <Bar
                    dataKey="shap_value"
                    radius={[4, 4, 4, 4]}
                    barSize={18}
                    isAnimationActive={false}
                  >
                    {shapData.map((entry) => (
                      <Cell
                        key={entry.feature}
                        fill={entry.shap_value >= 0 ? "#F43F5E" : "#10B981"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-3 space-y-1.5 border-t border-sky-500/10 pt-3">
              {shapData.map((feat) => (
                <div
                  key={feat.feature}
                  className="flex items-center justify-between rounded-md bg-slate-900/60 px-2.5 py-1.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        feat.shap_value >= 0 ? "bg-rose-500" : "bg-emerald-400"
                      }`}
                    />
                    <span className="font-mono-num font-semibold text-slate-200">
                      {feat.feature}
                    </span>
                    <span className="font-mono-num text-[11px] text-slate-400">
                      ={" "}
                      {feat.feature === "Amount"
                        ? formatCurrency(feat.raw_value)
                        : feat.raw_value.toFixed(3)}
                    </span>
                  </div>
                  <span
                    className={`font-mono-num font-semibold ${
                      feat.shap_value >= 0 ? "text-rose-400" : "text-emerald-400"
                    }`}
                  >
                    {feat.shap_value >= 0 ? "+" : ""}
                    {feat.shap_value.toFixed(4)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Section B: Interactive "What-If" Sandbox with 1-Click Presets */}
          <div className="glass-card rounded-xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-sky-400" />
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                    What-If Sandbox
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Perturb live features and re-score via LightGBM + SHAP
                  </p>
                </div>
              </div>

              {isModified ? (
                <button
                  type="button"
                  id="whatif-reset-btn"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[11px] font-medium text-sky-300 transition-colors hover:bg-sky-500/20"
                >
                  <RotateCcw className="h-3 w-3" />
                  Original
                </button>
              ) : null}
            </div>

            {/* Quick Scenario Presets */}
            <div className="mb-4 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-slate-500 mr-1">
                <Wand2 className="h-3 w-3 text-sky-400" />
                Presets:
              </span>
              {WHATIF_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  id={preset.id}
                  type="button"
                  onClick={() => {
                    setAmountVal(preset.amount);
                    setV14Val(preset.v14);
                    setV17Val(preset.v17);
                    triggerWhatIfScore(preset.amount, preset.v14, preset.v17);
                  }}
                  className="rounded-md border border-sky-500/20 bg-slate-900/80 px-2 py-1 text-[11px] font-medium text-slate-300 transition-all hover:border-sky-400/50 hover:bg-sky-500/15 hover:text-sky-200 active:scale-[0.97]"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="space-y-4">
              {/* Amount Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="whatif-amount" className="font-medium text-slate-200">
                    Transaction Amount (₹)
                  </label>
                  <span className="font-mono-num rounded bg-slate-900 px-2 py-0.5 font-semibold text-sky-300">
                    {formatCurrency(amountVal)}
                  </span>
                </div>
                <input
                  id="whatif-amount"
                  type="range"
                  min={50}
                  max={250000}
                  step={250}
                  value={Math.min(250000, Math.max(50, amountVal))}
                  onChange={(e) => {
                    const next = parseFloat(e.target.value);
                    setAmountVal(next);
                    triggerWhatIfScore(next, v14Val, v17Val);
                  }}
                  className="sentinel-slider w-full"
                />
                <div className="flex justify-between font-mono-num text-[10px] text-slate-500">
                  <span>₹50</span>
                  <span>Orig: {formatCurrency(transaction.amount)}</span>
                  <span>₹2,50,000</span>
                </div>
              </div>

              {/* V14 Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="whatif-v14" className="font-medium text-slate-200">
                    Feature V14 <span className="text-slate-500">(Strong Fraud Signal)</span>
                  </label>
                  <span className="font-mono-num rounded bg-slate-900 px-2 py-0.5 font-semibold text-sky-300">
                    {v14Val.toFixed(2)}
                  </span>
                </div>
                <input
                  id="whatif-v14"
                  type="range"
                  min={-12}
                  max={4}
                  step={0.1}
                  value={Math.min(4, Math.max(-12, v14Val))}
                  onChange={(e) => {
                    const next = parseFloat(e.target.value);
                    setV14Val(next);
                    triggerWhatIfScore(amountVal, next, v17Val);
                  }}
                  className="sentinel-slider w-full"
                />
                <div className="flex justify-between font-mono-num text-[10px] text-slate-500">
                  <span>-12.0 (High Risk)</span>
                  <span>Orig: {(transaction.features.V14 ?? 0).toFixed(2)}</span>
                  <span>+4.0 (Safe)</span>
                </div>
              </div>

              {/* V17 Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="whatif-v17" className="font-medium text-slate-200">
                    Feature V17 <span className="text-slate-500">(Behavioral Anomaly)</span>
                  </label>
                  <span className="font-mono-num rounded bg-slate-900 px-2 py-0.5 font-semibold text-sky-300">
                    {v17Val.toFixed(2)}
                  </span>
                </div>
                <input
                  id="whatif-v17"
                  type="range"
                  min={-12}
                  max={4}
                  step={0.1}
                  value={Math.min(4, Math.max(-12, v17Val))}
                  onChange={(e) => {
                    const next = parseFloat(e.target.value);
                    setV17Val(next);
                    triggerWhatIfScore(amountVal, v14Val, next);
                  }}
                  className="sentinel-slider w-full"
                />
                <div className="flex justify-between font-mono-num text-[10px] text-slate-500">
                  <span>-12.0 (High Risk)</span>
                  <span>Orig: {(transaction.features.V17 ?? 0).toFixed(2)}</span>
                  <span>+4.0 (Safe)</span>
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2 rounded-lg border border-sky-500/15 bg-sky-500/5 px-3 py-2 text-[11px] text-slate-300">
              <Activity className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span>
                Dragging <span className="font-mono-num text-sky-300">V14</span> or{" "}
                <span className="font-mono-num text-sky-300">V17</span> negative simulates anomalous PCA risk vectors and recalculates SHAP live.
              </span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

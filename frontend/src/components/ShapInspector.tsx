"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  Flag,
  Lock,
  MessageSquareText,
  ShieldAlert,
  Sparkles,
  Unlock,
} from "lucide-react";
import { buildPlainEnglishSummary, formatMoney } from "@/lib/microservice";
import type {
  CurrencyCode,
  DecisionLabel,
  FeedTransaction,
} from "@/types/command-center";
import { AnimatedNumber } from "./AnimatedNumber";
import { CreditCardVisualizer } from "./CreditCardVisualizer";

interface ShapInspectorProps {
  transaction: FeedTransaction | null;
  currency: CurrencyCode;
}

const DECISION_META: Record<
  DecisionLabel,
  {
    badge: string;
    ringColor: string;
    textColor: string;
    label: string;
    icon: typeof ShieldAlert;
  }
> = {
  APPROVE: {
    badge: "border-emerald-500/35 bg-emerald-500/12 text-emerald-300",
    ringColor: "#10B981",
    textColor: "text-emerald-400",
    label: "APPROVED — Frictionless Pass",
    icon: CheckCircle2,
  },
  FLAG_2FA: {
    badge: "border-amber-500/35 bg-amber-500/12 text-amber-300",
    ringColor: "#F59E0B",
    textColor: "text-amber-300",
    label: "FLAGGED — Step-Up 2FA OTP",
    icon: AlertTriangle,
  },
  HARD_BLOCK: {
    badge: "border-rose-500/45 bg-rose-500/15 text-rose-300",
    ringColor: "#F43F5E",
    textColor: "text-rose-400",
    label: "HARD BLOCKED — Declined",
    icon: ShieldAlert,
  },
};

function ProbabilityGauge({
  probability,
  ringColor,
}: {
  probability: number;
  ringColor: string;
}) {
  const radius = 31;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, probability));
  const offset = circumference * (1 - clamped);

  return (
    <div className="relative flex h-[78px] w-[78px] shrink-0 items-center justify-center">
      <svg className="h-[78px] w-[78px] -rotate-90" viewBox="0 0 80 80">
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="rgba(30, 41, 59, 0.9)"
          strokeWidth="6.5"
        />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke={ringColor}
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{
            transition:
              "stroke-dashoffset 450ms cubic-bezier(0.22, 1, 0.36, 1), stroke 250ms ease",
            filter: `drop-shadow(0 0 8px ${ringColor}66)`,
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <AnimatedNumber
          id="inspector-risk-pct"
          value={clamped * 100}
          duration={340}
          formatter={(v) => `${v.toFixed(1)}%`}
          className="font-mono-num text-sm font-bold text-slate-50"
        />
        <span className="text-[7px] font-semibold uppercase tracking-widest text-slate-400">
          Risk
        </span>
      </div>
    </div>
  );
}

export function ShapInspector({ transaction, currency }: ShapInspectorProps) {
  const [frozenCards, setFrozenCards] = useState<Record<string, boolean>>({});
  const [escalatedCases, setEscalatedCases] = useState<Record<string, boolean>>({});

  if (!transaction) {
    return (
      <aside
        id="shap-inspector"
        aria-label="SHAP Explainability Inspector"
        className="animate-fade-up flex h-[740px] flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-900/70 p-6 text-center backdrop-blur-md shadow-glass"
        style={{ animationDelay: "80ms" }}
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-sky-500/25 bg-sky-500/10 text-sky-400">
          <Sparkles className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-sm font-semibold text-slate-100">
          Card & SHAP Explainability Inspector
        </h2>
        <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-400">
          Select any transaction from the Live Tape or click{" "}
          <span className="text-rose-300">Simulate Fraud Attack</span> to inspect
          the 3D EMV card profile and local LightGBM SHAP drivers.
        </p>
      </aside>
    );
  }

  const meta = DECISION_META[transaction.decision];
  const DecisionIcon = meta.icon;
  const maxAbsImpact = Math.max(
    0.25,
    ...transaction.top_reasons.map((r) => Math.abs(r.shap_impact))
  );
  const summary = buildPlainEnglishSummary(transaction, currency);
  const isCardFrozen = Boolean(frozenCards[transaction.transaction_id]);
  const isEscalated = Boolean(escalatedCases[transaction.transaction_id]);

  const groundTruthOutcome =
    transaction.actual_class === null
      ? null
      : transaction.actual_class === 1
      ? transaction.decision !== "APPROVE"
        ? {
            label: "True Positive (Caught)",
            tone: "text-emerald-300 border-emerald-500/30 bg-emerald-500/10",
          }
        : {
            label: "False Negative (Missed)",
            tone: "text-rose-300 border-rose-500/40 bg-rose-500/15",
          }
      : transaction.decision === "APPROVE"
      ? {
          label: "True Negative (Clean)",
          tone: "text-sky-300 border-sky-500/30 bg-sky-500/10",
        }
      : {
          label: "False Positive (Friction)",
          tone: "text-amber-300 border-amber-500/35 bg-amber-500/10",
        };

  return (
    <aside
      id="shap-inspector"
      aria-label="SHAP Explainability Inspector"
      className="animate-fade-up flex h-[740px] flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70 backdrop-blur-md shadow-glass"
      style={{ animationDelay: "80ms" }}
    >
      {/* Inspector Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-sky-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-100">
            Card & SHAP Inspector
          </h2>
        </div>
        <span
          id="inspector-tx-id"
          className="font-mono-num rounded border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-300"
        >
          {transaction.transaction_id}
        </span>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-2.5 overflow-y-auto px-3 py-2.5">
        {/* Interactive 3D Metallic Credit Card Visualizer (Real Image) */}
        <CreditCardVisualizer
          transaction={transaction}
          currency={currency}
          isCardFrozen={isCardFrozen}
        />

        {/* Decision Breakdown, Radial Probability Gauge & Analyst Actions */}
        <div className="rounded-xl border border-slate-800 bg-[#070C1C]/90 p-2.5">
          <div className="flex items-center gap-3">
            <ProbabilityGauge
              probability={transaction.fraud_probability}
              ringColor={meta.ringColor}
            />

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <div
                  id="inspector-decision-badge"
                  className={`font-mono-num inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide ${meta.badge}`}
                >
                  <DecisionIcon className="h-3 w-3" />
                  {transaction.decision}
                </div>
                <span className="font-mono-num text-[10px] text-sky-300">
                  {transaction.latency_ms.toFixed(2)} ms
                </span>
              </div>

              <div className="truncate text-[11px] font-medium text-slate-200">
                {meta.label}
              </div>

              {/* Analyst Tactical Action Buttons */}
              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  id="btn-freeze-card"
                  type="button"
                  onClick={() =>
                    setFrozenCards((prev) => ({
                      ...prev,
                      [transaction.transaction_id]: !isCardFrozen,
                    }))
                  }
                  className={`inline-flex flex-1 items-center justify-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition-all ${
                    isCardFrozen
                      ? "border-sky-400/50 bg-sky-500/20 text-sky-200"
                      : "border-slate-700/90 bg-slate-900/90 text-slate-300 hover:border-sky-500/40 hover:text-sky-200"
                  }`}
                >
                  {isCardFrozen ? (
                    <>
                      <Unlock className="h-3 w-3 text-sky-300" />
                      Unfreeze
                    </>
                  ) : (
                    <>
                      <Lock className="h-3 w-3 text-sky-400" />
                      Freeze Card
                    </>
                  )}
                </button>

                <button
                  id="btn-escalate-case"
                  type="button"
                  onClick={() =>
                    setEscalatedCases((prev) => ({
                      ...prev,
                      [transaction.transaction_id]: !isEscalated,
                    }))
                  }
                  className={`inline-flex flex-1 items-center justify-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition-all ${
                    isEscalated
                      ? "border-rose-400/55 bg-rose-500/20 text-rose-200"
                      : "border-slate-700/90 bg-slate-900/90 text-slate-300 hover:border-rose-500/40 hover:text-rose-200"
                  }`}
                >
                  <Flag className="h-3 w-3 text-rose-400" />
                  {isEscalated ? "SAR Filed" : "File SAR"}
                </button>
              </div>
            </div>
          </div>

          {/* Policy Context & Ground Truth Outcome */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-800/80 pt-1.5 text-[10px]">
            <span className="font-mono-num text-slate-400">
              2FA {(transaction.stepUpThresholdAtScore * 100).toFixed(0)}% · Block{" "}
              {(transaction.blockThresholdAtScore * 100).toFixed(0)}%
            </span>
            {groundTruthOutcome ? (
              <span
                className={`font-mono-num rounded border px-1.5 py-0.5 text-[10px] font-semibold ${groundTruthOutcome.tone}`}
              >
                {groundTruthOutcome.label}
              </span>
            ) : null}
          </div>
        </div>

        {/* Plain-English Decision Summary */}
        <div
          id="inspector-summary"
          className="rounded-xl border border-sky-500/25 bg-sky-500/[0.06] px-2.5 py-2"
        >
          <div className="mb-0.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
            <MessageSquareText className="h-3 w-3" />
            Decision Rationale
          </div>
          <p className="text-[11px] leading-snug text-slate-200">{summary}</p>
        </div>

        {/* Top 3 SHAP Drivers with Animated Horizontal Progress Bars */}
        <div className="rounded-xl border border-slate-800 bg-[#070C1C]/90 p-2.5">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 text-sky-400" />
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-200">
                Top 3 SHAP Drivers
              </h3>
            </div>
            <span className="font-mono-num text-[10px] text-slate-400">
              Log-Odds Impact
            </span>
          </div>

          <div className="space-y-1.5">
            {transaction.top_reasons.map((reason, idx) => {
              const isRisk = reason.direction === "INCREASES_RISK";
              const barPct = Math.max(
                8,
                Math.min(100, (Math.abs(reason.shap_impact) / maxAbsImpact) * 100)
              );

              return (
                <div
                  key={`${transaction.transaction_id}-${reason.feature}-${idx}`}
                  className="space-y-1 rounded-lg border border-slate-800/90 bg-slate-900/60 px-2.5 py-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="font-mono-num flex h-4 w-4 shrink-0 items-center justify-center rounded bg-slate-800 text-[9px] font-bold text-slate-300">
                        #{idx + 1}
                      </span>
                      <span className="font-mono-num text-xs font-bold text-slate-100">
                        {reason.feature}
                      </span>
                      <span className="font-mono-num truncate text-[10px] text-slate-400">
                        val{" "}
                        {reason.feature === "Amount"
                          ? formatMoney(reason.value, currency)
                          : reason.value.toFixed(3)}
                      </span>
                    </div>

                    <span
                      className={`font-mono-num inline-flex shrink-0 items-center gap-0.5 text-xs font-bold ${
                        isRisk ? "text-rose-400" : "text-emerald-400"
                      }`}
                    >
                      {isRisk ? (
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowDownRight className="h-3.5 w-3.5" />
                      )}
                      {reason.shap_impact >= 0 ? "+" : ""}
                      {reason.shap_impact.toFixed(4)}
                    </span>
                  </div>

                  {/* Animated Horizontal Progress Bar */}
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`animate-bar-grow h-full rounded-full ${
                        isRisk
                          ? "bg-gradient-to-r from-rose-600 to-rose-400"
                          : "bg-gradient-to-r from-emerald-600 to-emerald-400"
                      }`}
                      style={{
                        width: `${barPct}%`,
                        animationDelay: `${idx * 70}ms`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-slate-800 bg-[#070B1A]/85 px-3.5 py-1.5 font-mono-num text-[10px] text-slate-500">
        Exact TreeSHAP attributions computed live per authorization.
      </div>
    </aside>
  );
}

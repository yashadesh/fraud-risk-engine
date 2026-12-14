"use client";

import React from "react";
import { AlertOctagon, Clock, ShieldCheck, Target } from "lucide-react";
import { formatCurrency } from "@/lib/api";
import type { RecalculateResponse } from "@/types/fraud";
import { AnimatedNumber } from "./AnimatedNumber";

interface KpiTelemetryCardsProps {
  simulation: RecalculateResponse | null;
  avgLatencyMs: number;
  p95LatencyMs: number;
  velocity1m: number;
  totalProcessedLive: number;
}

export function KpiTelemetryCards({
  simulation,
  avgLatencyMs,
  p95LatencyMs,
  velocity1m,
  totalProcessedLive,
}: KpiTelemetryCardsProps) {
  const netSaved = simulation?.net_fraud_saved_eur ?? 0;
  const grossSaved = simulation?.gross_fraud_saved_eur ?? 0;
  const frictionCost = simulation?.fp_friction_cost_eur ?? 0;
  const catchRate = simulation?.catch_rate_pct ?? 0;
  const precision = simulation?.precision_pct ?? 0;
  const tp = simulation?.counts.true_positives ?? 0;
  const totalFrauds = simulation?.counts.total_frauds ?? 0;
  const fp = simulation?.counts.false_positives ?? 0;
  const latencyHealthPct =
    avgLatencyMs > 0 ? Math.max(12, Math.min(100, (1 - avgLatencyMs / 80) * 100)) : 0;

  return (
    <section
      aria-label="Key Risk Operations Telemetry"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {/* KPI 1: Net Fraud Prevented */}
      <div
        className="glass-card glass-card-interactive animate-fade-up relative overflow-hidden rounded-xl p-4"
        style={{ animationDelay: "0ms" }}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Net Fraud Prevented
          </span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <AnimatedNumber
            id="kpi-net-fraud-saved"
            value={netSaved}
            formatter={(v) => formatCurrency(v)}
            className="font-mono-num text-2xl font-bold tracking-tight text-emerald-400"
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
          <span>Gross intercepted</span>
          <span className="font-mono-num text-slate-300">
            {formatCurrency(grossSaved)}
          </span>
        </div>
        <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-slate-800/80">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500/70 to-emerald-400 transition-all duration-500"
            style={{ width: `${Math.min(100, Math.max(8, catchRate))}%` }}
          />
        </div>
      </div>

      {/* KPI 2: False-Positive Friction Cost */}
      <div
        className="glass-card glass-card-interactive animate-fade-up relative overflow-hidden rounded-xl p-4"
        style={{ animationDelay: "60ms" }}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            FP Friction Cost
          </span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/12 text-amber-400">
            <AlertOctagon className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <AnimatedNumber
            id="kpi-fp-friction-cost"
            value={frictionCost}
            formatter={(v) => formatCurrency(v)}
            className="font-mono-num text-2xl font-bold tracking-tight text-amber-400"
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
          <span>Impacted legit txns</span>
          <span className="font-mono-num text-slate-300">
            {fp} <span className="text-slate-500">(₹180 / ₹1,350)</span>
          </span>
        </div>
        <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-slate-800/80">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500/70 to-amber-400 transition-all duration-500"
            style={{ width: `${Math.min(100, Math.max(5, (frictionCost / 36000) * 100))}%` }}
          />
        </div>
      </div>

      {/* KPI 3: Fraud Catch Rate */}
      <div
        className="glass-card glass-card-interactive animate-fade-up relative overflow-hidden rounded-xl p-4"
        style={{ animationDelay: "120ms" }}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Fraud Catch Rate
          </span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/12 text-sky-400">
            <Target className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2.5">
          <AnimatedNumber
            id="kpi-catch-rate"
            value={catchRate}
            formatter={(v) => `${v.toFixed(1)}%`}
            className="font-mono-num text-2xl font-bold tracking-tight text-slate-50"
          />
          <span className="font-mono-num rounded bg-sky-500/10 px-1.5 py-0.5 text-[11px] font-medium text-sky-300">
            {tp}/{totalFrauds} caught
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
          <span>Alert precision</span>
          <span className="font-mono-num text-slate-300">
            {precision.toFixed(1)}%
          </span>
        </div>
        <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-slate-800/80">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-500/70 to-sky-300 transition-all duration-500"
            style={{ width: `${Math.min(100, Math.max(6, precision))}%` }}
          />
        </div>
      </div>

      {/* KPI 4: Avg Inference Latency */}
      <div
        className="glass-card glass-card-interactive animate-fade-up relative overflow-hidden rounded-xl p-4"
        style={{ animationDelay: "180ms" }}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Avg Inference Latency
          </span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/12 text-sky-400">
            <Clock className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2.5">
          <span
            id="kpi-avg-latency"
            className="font-mono-num text-2xl font-bold tracking-tight text-sky-300"
          >
            {avgLatencyMs > 0 ? (
              <>
                <AnimatedNumber
                  value={avgLatencyMs}
                  duration={260}
                  formatter={(v) => v.toFixed(2)}
                />
                <span className="ml-1 text-sm font-medium text-slate-400">ms</span>
              </>
            ) : (
              "—"
            )}
          </span>
          {p95LatencyMs > 0 ? (
            <span className="font-mono-num text-[11px] text-slate-400">
              P95 {p95LatencyMs.toFixed(1)}ms
            </span>
          ) : null}
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
          <span>Velocity (60s)</span>
          <span className="font-mono-num text-slate-300">
            {velocity1m} txns{" "}
            <span className="text-slate-500">· {totalProcessedLive} total</span>
          </span>
        </div>
        <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-slate-800/80">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-500"
            style={{ width: `${latencyHealthPct}%` }}
          />
        </div>
      </div>
    </section>
  );
}

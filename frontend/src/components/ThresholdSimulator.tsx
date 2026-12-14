"use client";

import React from "react";
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompactInr, formatCurrency } from "@/lib/api";
import type { RecalculateResponse } from "@/types/fraud";

interface ThresholdSimulatorProps {
  t2fa: number;
  tBlock: number;
  onChangeT2fa: (value: number) => void;
  onChangeTBlock: (value: number) => void;
  onResetDefaults: () => void;
  simulation: RecalculateResponse | null;
  isLoading: boolean;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    payload?: {
      threshold: number;
      t_2fa: number;
      fraud_saved_eur: number;
      net_fraud_saved_eur: number;
      friction_cost_eur: number;
      catch_rate_pct: number;
      precision_pct: number;
    };
  }>;
  label?: number;
}

function SimulatorTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="glass-card rounded-lg px-3 py-2.5 text-xs">
      <div className="mb-1.5 flex items-center justify-between gap-4 border-b border-sky-500/15 pb-1">
        <span className="font-medium text-slate-300">Auto-Block</span>
        <span className="font-mono-num font-semibold text-sky-300">
          {pt.threshold.toFixed(2)}
        </span>
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="text-emerald-400">Fraud Saved</span>
          <span className="font-mono-num font-semibold text-slate-100">
            {formatCurrency(pt.fraud_saved_eur)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-amber-400">Friction Cost</span>
          <span className="font-mono-num font-semibold text-slate-100">
            {formatCurrency(pt.friction_cost_eur)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-slate-800 pt-1">
          <span className="text-slate-400">Recall / Precision</span>
          <span className="font-mono-num text-slate-200">
            {pt.catch_rate_pct.toFixed(1)}% / {pt.precision_pct.toFixed(1)}%
          </span>
        </div>
      </div>
    </div>
  );
}

export function ThresholdSimulator({
  t2fa,
  tBlock,
  onChangeT2fa,
  onChangeTBlock,
  onResetDefaults,
  simulation,
  isLoading,
}: ThresholdSimulatorProps) {
  const curveData = simulation?.threshold_curve ?? [];
  const counts = simulation?.counts;

  // Find closest X point on threshold_curve so Recharts ReferenceLine aligns sharply
  const closestMarker = curveData.length
    ? curveData.reduce((prev, curr) =>
        Math.abs(curr.threshold - tBlock) < Math.abs(prev.threshold - tBlock)
          ? curr
          : prev
      ).threshold
    : tBlock;

  const approvedPct = Math.round(t2fa * 100);
  const stepUpPct = Math.max(1, Math.round((tBlock - t2fa) * 100));
  const blockedPct = Math.max(1, 100 - approvedPct - stepUpPct);

  return (
    <div className="glass-card animate-fade-up flex h-[600px] flex-col justify-between overflow-hidden rounded-xl" style={{ animationDelay: "80ms" }}>
      {/* Header */}
      <div className="flex items-center justify-between border-b border-sky-500/15 px-4 py-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            Threshold &amp; Financial Simulator
          </h2>
        </div>
        <button
          type="button"
          onClick={onResetDefaults}
          className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900/70 px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-sky-500/35 hover:text-sky-200"
          title="Reset thresholds to 0.35 / 0.75"
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </button>
      </div>

      {/* Main Content */}
      <div className="flex flex-1 flex-col justify-between gap-4 overflow-y-auto p-4">
        {/* Dual Threshold Sliders */}
        <div className="space-y-4">
          {/* 2FA Threshold Slider */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="slider-t2fa"
                className="flex items-center gap-2 font-medium text-slate-200"
              >
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                2FA Challenge Threshold
              </label>
              <span className="font-mono-num rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-300">
                {t2fa.toFixed(2)}
              </span>
            </div>
            <input
              id="slider-t2fa"
              type="range"
              min={0.05}
              max={0.90}
              step={0.01}
              value={t2fa}
              onChange={(e) => {
                const next = parseFloat(e.target.value);
                onChangeT2fa(Math.min(next, Number((tBlock - 0.05).toFixed(2))));
              }}
              className="sentinel-slider sentinel-slider-amber w-full"
            />
          </div>

          {/* Auto-Block Threshold Slider */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="slider-tblock"
                className="flex items-center gap-2 font-medium text-slate-200"
              >
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                Auto-Block Threshold
              </label>
              <span className="font-mono-num rounded-md border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 font-semibold text-rose-300">
                {tBlock.toFixed(2)}
              </span>
            </div>
            <input
              id="slider-tblock"
              type="range"
              min={0.10}
              max={0.95}
              step={0.01}
              value={tBlock}
              onChange={(e) => {
                const next = parseFloat(e.target.value);
                onChangeTBlock(Math.max(next, Number((t2fa + 0.05).toFixed(2))));
              }}
              className="sentinel-slider sentinel-slider-rose w-full"
            />
          </div>

          {/* 3-Tier Policy Spectrum Visual Bar */}
          <div className="space-y-1.5 pt-0.5">
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-900 ring-1 ring-slate-800">
              <div
                className="bg-emerald-500/80 transition-all duration-150"
                style={{ width: `${approvedPct}%` }}
                title={`APPROVED (< ${t2fa.toFixed(2)})`}
              />
              <div
                className="bg-amber-500/85 transition-all duration-150"
                style={{ width: `${stepUpPct}%` }}
                title={`STEP_UP_2FA (${t2fa.toFixed(2)} – ${tBlock.toFixed(2)})`}
              />
              <div
                className="bg-rose-500/90 transition-all duration-150"
                style={{ width: `${blockedPct}%` }}
                title={`BLOCKED (≥ ${tBlock.toFixed(2)})`}
              />
            </div>
            <div className="flex items-center justify-between font-mono-num text-[10px] text-slate-400">
              <span className="text-emerald-400">
                APPROVED ({counts?.approved ?? 0})
              </span>
              <span className="text-amber-300">
                2FA ({counts?.step_up_2fa ?? 0})
              </span>
              <span className="text-rose-400">
                BLOCKED ({counts?.blocked ?? 0})
              </span>
            </div>
          </div>
        </div>

        {/* Live Recharts Curve: Fraud Saved (€) vs Customer Friction Cost (€) */}
        <div className="flex min-h-[245px] flex-1 flex-col rounded-xl border border-sky-500/15 bg-[#070C1B]/80 p-3">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h3 className="text-xs font-semibold text-slate-200">
                Fraud Saved vs. Customer Friction
              </h3>
              <p className="text-[11px] text-slate-400">
                600-txn chronological holdout sweep
              </p>
            </div>
            <div className="flex items-center gap-3 text-[10px] font-medium">
              <span className="flex items-center gap-1 text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Saved (₹)
              </span>
              <span className="flex items-center gap-1 text-amber-400">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                Friction (₹)
              </span>
            </div>
          </div>

          <div className="h-[205px] w-full">
            {curveData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={curveData}
                  margin={{ top: 8, right: 6, left: -4, bottom: 2 }}
                >
                  <defs>
                    <linearGradient id="fraudSavedGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.34} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="rgba(148, 163, 184, 0.1)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="threshold"
                    tick={{ fill: "#94A3B8", fontSize: 10, fontFamily: "var(--font-jetbrains-mono)" }}
                    tickFormatter={(v: number) => v.toFixed(2)}
                    axisLine={{ stroke: "rgba(56, 189, 248, 0.2)" }}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="saved"
                    tick={{ fill: "#10B981", fontSize: 10, fontFamily: "var(--font-jetbrains-mono)" }}
                    tickFormatter={(v: number) => formatCompactInr(v)}
                    axisLine={false}
                    tickLine={false}
                    width={54}
                  />
                  <YAxis
                    yAxisId="friction"
                    orientation="right"
                    tick={{ fill: "#F59E0B", fontSize: 10, fontFamily: "var(--font-jetbrains-mono)" }}
                    tickFormatter={(v: number) => formatCompactInr(v)}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                  />
                  <Tooltip content={<SimulatorTooltip />} />
                  <ReferenceLine
                    yAxisId="saved"
                    x={closestMarker}
                    stroke="#38BDF8"
                    strokeDasharray="4 3"
                    strokeWidth={1.5}
                  />
                  <Area
                    yAxisId="saved"
                    type="monotone"
                    dataKey="fraud_saved_eur"
                    name="Fraud Saved (₹)"
                    stroke="#10B981"
                    strokeWidth={2}
                    fill="url(#fraudSavedGrad)"
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="friction"
                    type="monotone"
                    dataKey="friction_cost_eur"
                    name="Customer Friction (₹)"
                    stroke="#F59E0B"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4, fill: "#F59E0B", stroke: "#050816", strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                Loading financial simulation curve...
              </div>
            )}
          </div>
        </div>

        {/* Summary Metrics Strip */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Precision
            </div>
            <div className="font-mono-num mt-0.5 text-sm font-semibold text-sky-300">
              {simulation ? `${simulation.precision_pct.toFixed(1)}%` : "—"}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Missed Fraud
            </div>
            <div className="font-mono-num mt-0.5 text-sm font-semibold text-rose-400">
              {simulation ? formatCurrency(simulation.fraud_missed_eur) : "—"}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Status
            </div>
            <div className="font-mono-num mt-0.5 text-xs font-medium text-emerald-400">
              {isLoading ? "Updating..." : "Synced"}
            </div>
          </div>
        </div>
      </div>

      {/* Cost Policy Footer */}
      <div className="border-t border-sky-500/10 bg-[#070C1A]/80 px-4 py-2 font-mono-num text-[11px] text-slate-400">
        Cost Model: <span className="text-emerald-400">Approve ₹0</span> ·{" "}
        <span className="text-amber-300">2FA ₹180</span> ·{" "}
        <span className="text-rose-400">FP Block ₹1,350</span>
      </div>
    </div>
  );
}

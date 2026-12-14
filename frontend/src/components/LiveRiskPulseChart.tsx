"use client";

import React, { useMemo } from "react";
import { Activity, Radar, ShieldAlert } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency } from "@/lib/api";
import type { PsiStatus, ScoredTransaction } from "@/types/fraud";

interface LiveRiskPulseChartProps {
  transactions: ScoredTransaction[];
  t2fa: number;
  tBlock: number;
  psiDrift: number;
  psiStatus: PsiStatus;
  psiByFeature: Record<string, number>;
  onSelectTransaction: (txn: ScoredTransaction) => void;
}

interface PulsePoint {
  idx: number;
  id: string;
  score: number;
  amount: number;
  decision: string;
  txn: ScoredTransaction;
}

interface PulseTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: PulsePoint }>;
}

function PulseTooltip({ active, payload }: PulseTooltipProps) {
  if (!active || !payload || !payload[0]?.payload) return null;
  const pt = payload[0].payload;
  const scoreColor =
    pt.decision === "BLOCKED"
      ? "text-rose-400"
      : pt.decision === "STEP_UP_2FA"
      ? "text-amber-300"
      : "text-emerald-400";

  return (
    <div className="glass-card rounded-lg px-3 py-2 text-xs">
      <div className="flex items-center justify-between gap-4">
        <span className="font-mono-num font-semibold text-slate-100">{pt.id}</span>
        <span className={`font-mono-num text-[11px] font-semibold ${scoreColor}`}>
          {pt.decision}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-4 text-[11px] text-slate-300">
        <span>Risk Score</span>
        <span className={`font-mono-num font-semibold ${scoreColor}`}>
          {(pt.score * 100).toFixed(2)}%
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-[11px] text-slate-400">
        <span>Amount</span>
        <span className="font-mono-num text-slate-200">{formatCurrency(pt.amount)}</span>
      </div>
    </div>
  );
}

export function LiveRiskPulseChart({
  transactions,
  t2fa,
  tBlock,
  psiDrift,
  psiStatus,
  psiByFeature,
  onSelectTransaction,
}: LiveRiskPulseChartProps) {
  const pulseData: PulsePoint[] = useMemo(() => {
    const recent = transactions.slice(0, 45).reverse();
    return recent.map((txn, i) => ({
      idx: i + 1,
      id: txn.transaction_id,
      score: txn.risk_score,
      amount: txn.amount,
      decision: txn.decision,
      txn,
    }));
  }, [transactions]);

  const sessionBlockedValue = useMemo(() => {
    return transactions
      .filter((t) => t.decision === "BLOCKED")
      .reduce((acc, t) => acc + t.amount, 0);
  }, [transactions]);

  const sessionFlaggedCount = useMemo(() => {
    return transactions.filter((t) => t.decision !== "APPROVED").length;
  }, [transactions]);

  return (
    <section
      aria-label="Live Risk Signal Pulse and Feature PSI Telemetry"
      className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]"
    >
      {/* Left 65%: Real-Time Risk Signal Pulse */}
      <div className="glass-card animate-fade-up rounded-xl p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-65" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-sky-400" />
            </span>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Live Risk Signal Pulse
            </h2>
            <span className="font-mono-num text-[11px] text-slate-400">
              (Last {pulseData.length} scored txns)
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono-num text-[10px]">
            <span className="flex items-center gap-1 text-amber-300">
              <span className="h-[2px] w-3 bg-amber-400" /> 2FA {t2fa.toFixed(2)}
            </span>
            <span className="flex items-center gap-1 text-rose-400">
              <span className="h-[2px] w-3 bg-rose-500" /> Block {tBlock.toFixed(2)}
            </span>
          </div>
        </div>

        <div className="h-[118px] w-full">
          {pulseData.length > 1 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={pulseData}
                margin={{ top: 6, right: 8, left: -24, bottom: 0 }}
                onClick={(state) => {
                  const idxVal =
                    typeof state?.activeTooltipIndex === "number"
                      ? state.activeTooltipIndex
                      : Number(state?.activeTooltipIndex);
                  if (Number.isInteger(idxVal) && idxVal >= 0 && idxVal < pulseData.length) {
                    const pt = pulseData[idxVal];
                    if (pt?.txn) onSelectTransaction(pt.txn);
                  }
                }}
              >
                <defs>
                  <linearGradient id="riskPulseFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38BDF8" stopOpacity={0.38} />
                    <stop offset="65%" stopColor="#38BDF8" stopOpacity={0.08} />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="rgba(148, 163, 184, 0.08)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis dataKey="idx" hide />
                <YAxis
                  domain={[0, 1]}
                  ticks={[0, 0.5, 1]}
                  tick={{
                    fill: "#64748B",
                    fontSize: 10,
                    fontFamily: "var(--font-jetbrains-mono)",
                  }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<PulseTooltip />} />
                <ReferenceLine
                  y={t2fa}
                  stroke="#F59E0B"
                  strokeDasharray="4 4"
                  strokeOpacity={0.7}
                />
                <ReferenceLine
                  y={tBlock}
                  stroke="#F43F5E"
                  strokeDasharray="4 4"
                  strokeOpacity={0.8}
                />
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke="#38BDF8"
                  strokeWidth={2}
                  fill="url(#riskPulseFill)"
                  isAnimationActive={false}
                  dot={(props) => {
                    const { cx, cy, payload } = props as {
                      cx?: number;
                      cy?: number;
                      payload?: PulsePoint;
                    };
                    if (
                      cx === undefined ||
                      cy === undefined ||
                      !payload ||
                      payload.decision === "APPROVED"
                    ) {
                      return <g key={`empty-${cx}-${cy}`} />;
                    }
                    const color =
                      payload.decision === "BLOCKED" ? "#F43F5E" : "#F59E0B";
                    return (
                      <circle
                        key={`dot-${payload.id}`}
                        cx={cx}
                        cy={cy}
                        r={payload.decision === "BLOCKED" ? 4.5 : 3.5}
                        fill={color}
                        stroke="#050816"
                        strokeWidth={1.5}
                        className="cursor-pointer"
                      />
                    );
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center gap-2 text-xs text-slate-500">
              <Activity className="h-3.5 w-3.5 animate-pulse text-sky-400" />
              Warming up live risk signal pulse...
            </div>
          )}
        </div>
      </div>

      {/* Right 35%: Live PSI Drift Radar & Session Intercepts */}
      <div className="glass-card animate-fade-up rounded-xl p-4" style={{ animationDelay: "60ms" }}>
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radar className="h-4 w-4 text-sky-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              PSI Drift Telemetry
            </h2>
          </div>
          <span
            className={`font-mono-num rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
              psiStatus === "Drift"
                ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                : psiStatus === "Warning"
                ? "border-amber-500/35 bg-amber-500/12 text-amber-300"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
            }`}
          >
            {psiStatus} · {psiDrift.toFixed(3)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          {["V14", "V17", "V12", "Amount"].map((feat) => {
            const val = psiByFeature[feat] ?? 0;
            const pct = Math.min(100, Math.max(4, (val / 0.35) * 100));
            const color =
              val >= 0.25
                ? "bg-rose-500"
                : val >= 0.1
                ? "bg-amber-400"
                : "bg-emerald-400";
            return (
              <div key={feat} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono-num text-slate-300">{feat}</span>
                  <span className="font-mono-num text-slate-400">{val.toFixed(3)}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/95">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${color}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-sky-500/10 pt-2.5 text-[11px]">
          <span className="flex items-center gap-1.5 text-slate-400">
            <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
            Live Tape Blocked
          </span>
          <span className="font-mono-num font-semibold text-slate-100">
            {formatCurrency(sessionBlockedValue)}{" "}
            <span className="font-normal text-slate-400">
              ({sessionFlaggedCount} alerts)
            </span>
          </span>
        </div>
      </div>
    </section>
  );
}

"use client";

import React, { useMemo } from "react";
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, Globe2, Radar, ShieldAlert } from "lucide-react";
import { formatMoney } from "@/lib/microservice";
import {
  cardMetaForTransaction,
  DECISION_HEX,
  geoForTransaction,
  HQ_NODE,
} from "@/lib/visuals";
import type { CurrencyCode, FeedTransaction } from "@/types/command-center";

interface ThreatIntelStripProps {
  transactions: FeedTransaction[];
  selectedId: string | null;
  onSelectTransaction: (tx: FeedTransaction) => void;
  stepUpThreshold: number;
  blockThreshold: number;
  currency: CurrencyCode;
  isStreaming: boolean;
}

export function ThreatIntelStrip({
  transactions,
  selectedId,
  onSelectTransaction,
  stepUpThreshold,
  blockThreshold,
  currency,
  isStreaming,
}: ThreatIntelStripProps) {
  // Latest 14 transactions mapped onto the global payment network image
  const recentMapNodes = useMemo(() => {
    return transactions.slice(0, 14).map((tx, idx) => ({
      tx,
      geo: geoForTransaction(tx),
      card: cardMetaForTransaction(tx),
      isLatest: idx === 0,
    }));
  }, [transactions]);

  // Oldest -> newest for left-to-right live Recharts risk velocity wave
  const chartData = useMemo(() => {
    const slice = transactions.slice(0, 28).reverse();
    return slice.map((tx, i) => ({
      idx: i + 1,
      txId: tx.transaction_id,
      riskPct: Number((tx.fraud_probability * 100).toFixed(2)),
      amountText: formatMoney(tx.amount, currency),
      decision: tx.decision,
      tx,
    }));
  }, [transactions, currency]);

  const latest = recentMapNodes[0] ?? null;
  const recentBlocks = useMemo(
    () =>
      transactions
        .slice(0, 20)
        .filter((t) => t.decision === "HARD_BLOCK" || t.isSimulatedAttack).length,
    [transactions]
  );

  const posture =
    recentBlocks >= 2
      ? {
          label: "ELEVATED THREAT",
          style: "border-rose-500/45 bg-rose-500/15 text-rose-200",
        }
      : recentBlocks === 1
      ? {
          label: "ACTIVE INTERCEPT",
          style: "border-amber-500/40 bg-amber-500/15 text-amber-200",
        }
      : {
          label: "NOMINAL GUARD",
          style: "border-emerald-500/35 bg-emerald-500/12 text-emerald-200",
        };

  return (
    <section
      aria-label="Global Acquiring Threat Radar and Live Risk Velocity"
      className="grid grid-cols-1 gap-4 lg:grid-cols-[1.12fr_1fr]"
    >
      {/* Panel A: Global Payment-Rail Threat Map backed by real /images/world-map.jpg */}
      <div
        id="global-threat-map"
        className="animate-fade-up relative flex h-[184px] flex-col justify-between overflow-hidden rounded-xl border border-slate-800 bg-[#050919] shadow-glass"
      >
        {/* Real World Network Map Image */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/world-map.jpg"
          alt="Global Card Acquiring Network Map"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(5,8,22,0.72) 0%, rgba(5,8,22,0.12) 32%, rgba(5,8,22,0.15) 68%, rgba(5,8,22,0.86) 100%)",
          }}
        />

        {/* Animated Payment-Rail Arcs into Mumbai SentinelPay Scoring Hub */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {recentMapNodes.slice(0, 7).map(({ tx, geo, isLatest }) => {
            if (geo.city === HQ_NODE.city) return null;
            const midX = (geo.x + HQ_NODE.x) / 2;
            const midY = Math.min(geo.y, HQ_NODE.y) - 13;
            const color = DECISION_HEX[tx.decision];
            return (
              <path
                key={`arc-${tx.transaction_id}`}
                d={`M ${geo.x} ${geo.y} Q ${midX} ${midY} ${HQ_NODE.x} ${HQ_NODE.y}`}
                fill="none"
                stroke={color}
                strokeWidth={isLatest ? 0.65 : 0.38}
                strokeOpacity={isLatest ? 0.92 : 0.45}
                className="animate-arc-flow"
              />
            );
          })}
        </svg>

        {/* Mumbai Scoring Hub Anchor Beacon */}
        <div
          className="pointer-events-none absolute z-10"
          style={{ left: `${HQ_NODE.x}%`, top: `${HQ_NODE.y}%` }}
          title="SentinelPay Primary Scoring Hub — Mumbai, IN"
        >
          <span className="animate-ping-ripple absolute inline-flex h-4 w-4 rounded-full border border-sky-300/75" />
          <span className="relative -ml-1.5 -mt-1.5 flex h-3 w-3 items-center justify-center rounded-full border border-sky-200 bg-sky-400 shadow-[0_0_12px_#38BDF8]" />
        </div>

        {/* Interactive Clickable Transaction Ping Markers */}
        {recentMapNodes.map(({ tx, geo, card, isLatest }) => {
          const color = DECISION_HEX[tx.decision];
          const isSelected = selectedId === tx.transaction_id;
          return (
            <button
              key={`node-${tx.transaction_id}`}
              type="button"
              onClick={() => onSelectTransaction(tx)}
              style={{ left: `${geo.x}%`, top: `${geo.y}%` }}
              title={`${tx.transaction_id} · ${geo.city}, ${geo.country} · ${card.network} ••${card.last4} · ${(tx.fraud_probability * 100).toFixed(1)}%`}
              className="group absolute z-20 -translate-x-1/2 -translate-y-1/2 focus:outline-none"
            >
              {(isLatest || tx.decision !== "APPROVE" || isSelected) && (
                <span
                  className="animate-ping-ripple absolute left-1/2 top-1/2 h-4 w-4 rounded-full"
                  style={{
                    backgroundColor: `${color}55`,
                    border: `1px solid ${color}`,
                  }}
                />
              )}
              <span
                className={`relative block rounded-full transition-transform group-hover:scale-150 ${
                  isSelected ? "h-3 w-3 ring-2 ring-white" : isLatest ? "h-2.5 w-2.5" : "h-2 w-2"
                }`}
                style={{
                  backgroundColor: color,
                  boxShadow: `0 0 10px ${color}`,
                }}
              />
            </button>
          );
        })}

        {/* Top Overlay Bar */}
        <div className="relative z-20 flex items-center justify-between px-4 pt-2.5">
          <div className="flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-sky-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-100">
              Global Acquiring Corridor Radar
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono-num text-[10px]">
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Approve
            </span>
            <span className="inline-flex items-center gap-1 text-amber-300">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              2FA
            </span>
            <span className="inline-flex items-center gap-1 text-rose-300">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
              Block
            </span>
          </div>
        </div>

        {/* Bottom Corridor Ticker */}
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-4 pb-2.5 text-[11px]">
          {latest ? (
            <div className="flex min-w-0 items-center gap-2 text-slate-200">
              <Radar className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span className="font-mono-num truncate">
                <strong className="text-white">{latest.geo.city}, {latest.geo.country}</strong>
                {" → Mumbai Hub · "}
                <span className="text-sky-300">
                  {latest.card.network} ••{latest.card.last4}
                </span>
                {" · "}
                {latest.card.merchant}
              </span>
            </div>
          ) : (
            <span className="text-slate-400">Initializing global acquiring corridors...</span>
          )}

          <span className="font-mono-num rounded border border-slate-700/80 bg-[#050816]/80 px-2 py-0.5 text-[10px] text-sky-300">
            Hub: BOM-IN · {recentMapNodes.length} active nodes
          </span>
        </div>
      </div>

      {/* Panel B: Real-Time Risk Velocity Wave backed by darkened /images/ops-center.jpg */}
      <div
        id="risk-velocity-panel"
        className="animate-fade-up relative flex h-[184px] flex-col justify-between overflow-hidden rounded-xl border border-slate-800 bg-[#070C1D] shadow-glass"
        style={{ animationDelay: "35ms" }}
      >
        {/* Real Fraud Operations Center Photography with Dark Slate Legibility Scrim */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/ops-center.jpg"
          alt="SentinelPay Fraud Operations Center"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-28"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(95deg, rgba(5,8,22,0.88) 0%, rgba(8,13,29,0.8) 55%, rgba(5,8,22,0.9) 100%)",
          }}
        />

        {/* Header */}
        <div className="relative z-10 flex items-center justify-between px-4 pt-2.5">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-100">
              Live Fraud Probability Stream (%)
            </span>
            {/* Animated Equalizer Bars when live polling */}
            <div className="ml-1 flex h-3 items-end gap-[2px]" aria-hidden="true">
              {[0, 160, 310, 120, 250].map((delay, i) => (
                <span
                  key={i}
                  className={`w-[2.5px] rounded-full bg-sky-400 ${
                    isStreaming ? "animate-eq-bar" : "opacity-30"
                  }`}
                  style={{
                    height: `${8 + ((i * 3) % 6)}px`,
                    animationDelay: `${delay}ms`,
                  }}
                />
              ))}
            </div>
          </div>

          <span
            className={`font-mono-num inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wider ${posture.style}`}
          >
            {recentBlocks > 0 ? <ShieldAlert className="h-3 w-3" /> : null}
            {posture.label}
          </span>
        </div>

        {/* Interactive Recharts Area Stream */}
        <div className="relative z-10 h-[112px] w-full px-2">
          {chartData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              Sampling live card traffic...
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 8, right: 12, left: -20, bottom: 0 }}
                onClick={(state) => {
                  const rawIdx = state?.activeTooltipIndex;
                  const idx =
                    typeof rawIdx === "number"
                      ? rawIdx
                      : typeof rawIdx === "string"
                      ? Number(rawIdx)
                      : -1;
                  if (idx >= 0 && idx < chartData.length) {
                    onSelectTransaction(chartData[idx].tx);
                  }
                }}
              >
                <defs>
                  <linearGradient id="sentinelRiskFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F43F5E" stopOpacity={0.5} />
                    <stop offset="55%" stopColor="#38BDF8" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="idx" hide />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 50, 100]}
                  tick={{ fill: "#64748B", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ stroke: "rgba(56,189,248,0.35)", strokeWidth: 1 }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const item = payload[0].payload as (typeof chartData)[number];
                    return (
                      <div className="rounded-lg border border-slate-700 bg-[#050816]/95 px-2.5 py-1.5 text-[11px] shadow-xl">
                        <div className="font-mono-num font-bold text-slate-100">
                          {item.txId} · {item.amountText}
                        </div>
                        <div className="font-mono-num text-sky-300">
                          Risk: {item.riskPct.toFixed(1)}% ({item.decision})
                        </div>
                      </div>
                    );
                  }}
                />
                <ReferenceLine
                  y={stepUpThreshold * 100}
                  stroke="#F59E0B"
                  strokeDasharray="3 3"
                  strokeOpacity={0.8}
                />
                <ReferenceLine
                  y={blockThreshold * 100}
                  stroke="#F43F5E"
                  strokeDasharray="3 3"
                  strokeOpacity={0.85}
                />
                <Area
                  type="monotone"
                  dataKey="riskPct"
                  stroke="#38BDF8"
                  strokeWidth={2}
                  fill="url(#sentinelRiskFill)"
                  isAnimationActive={true}
                  animationDuration={320}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Footer Legend */}
        <div className="relative z-10 flex items-center justify-between px-4 pb-2 font-mono-num text-[10px] text-slate-400">
          <span>Click any spike to inspect SHAP drivers</span>
          <span>
            <span className="text-amber-300">
              — 2FA {(stepUpThreshold * 100).toFixed(0)}%
            </span>
            {" · "}
            <span className="text-rose-400">
              — Block {(blockThreshold * 100).toFixed(0)}%
            </span>
          </span>
        </div>
      </div>
    </section>
  );
}

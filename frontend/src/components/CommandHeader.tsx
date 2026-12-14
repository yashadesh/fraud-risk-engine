"use client";

import React, { useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Pause,
  Play,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from "lucide-react";
import type { PsiStatus, StreamSpeed } from "@/types/fraud";

interface CommandHeaderProps {
  isStreaming: boolean;
  onToggleStream: () => void;
  speed: StreamSpeed;
  onChangeSpeed: (speed: StreamSpeed) => void;
  psiDrift: number;
  psiStatus: PsiStatus;
  psiByFeature: Record<string, number>;
  onSimulateFraud: () => void;
  isInjecting: boolean;
  connectionState: "connected" | "paused" | "connecting" | "error";
  datasetSource?: string;
  totalRows?: number;
  onOpenDatasetStudio: () => void;
}

const SPEEDS: StreamSpeed[] = [1, 5, 20];

export function CommandHeader({
  isStreaming,
  onToggleStream,
  speed,
  onChangeSpeed,
  psiDrift,
  psiStatus,
  psiByFeature,
  onSimulateFraud,
  isInjecting,
  connectionState,
  datasetSource,
  totalRows,
  onOpenDatasetStudio,
}: CommandHeaderProps) {
  const [showPsiTooltip, setShowPsiTooltip] = useState(false);

  const psiConfig = {
    Healthy: {
      badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
      icon: CheckCircle2,
    },
    Warning: {
      badge: "border-amber-500/35 bg-amber-500/10 text-amber-300",
      icon: AlertTriangle,
    },
    Drift: {
      badge: "border-rose-500/40 bg-rose-500/15 text-rose-300",
      icon: ShieldAlert,
    },
  }[psiStatus];

  const PsiIcon = psiConfig.icon;
  const datasetLabel =
    !datasetSource ||
    datasetSource === "synthetic_fallback" ||
    datasetSource === "synthetic_inr_fallback"
      ? "Synthetic 20k · INR (₹)"
      : `${datasetSource} · INR (₹)`;

  return (
    <header className="sticky top-0 z-30 border-b border-sky-500/15 bg-[#050816]/88 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand & Animated Radar Shield Emblem */}
        <div className="flex items-center gap-3.5">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/10 text-sky-400 shadow-[inset_0_1px_0_rgba(56,189,248,0.28)]">
            {connectionState === "connected" ? (
              <span
                className="animate-radar-spin pointer-events-none absolute inset-0 rounded-xl opacity-55"
                style={{
                  background:
                    "conic-gradient(from 0deg, transparent 0deg, transparent 275deg, rgba(56,189,248,0.45) 360deg)",
                }}
              />
            ) : null}
            <ShieldCheck className="relative z-10 h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-base font-semibold tracking-tight text-slate-50 sm:text-lg">
                SentinelPay Risk Engine
              </h1>
              <span className="hidden items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-900/90 px-2 py-0.5 text-[11px] font-medium text-slate-300 sm:inline-flex">
                <span className="relative flex h-2 w-2">
                  {connectionState === "connected" ? (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  ) : null}
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      connectionState === "connected"
                        ? "bg-emerald-400"
                        : connectionState === "error"
                        ? "bg-rose-400"
                        : connectionState === "connecting"
                        ? "bg-sky-400 animate-pulse"
                        : "bg-slate-500"
                    }`}
                  />
                </span>
                {connectionState === "connected"
                  ? "LIVE STREAM"
                  : connectionState === "connecting"
                  ? "CONNECTING"
                  : connectionState === "error"
                  ? "API OFFLINE"
                  : "PAUSED"}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Real-Time Fraud Decision, PSI Drift &amp; SHAP Explainability
              <span className="ml-2 font-mono-num text-[11px] text-sky-400/85">
                · {datasetLabel}
                {totalRows ? ` (${totalRows.toLocaleString()} rows)` : ""}
              </span>
            </p>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {/* Load My CSV / Dataset Studio Button */}
          <button
            type="button"
            id="dataset-studio-btn"
            onClick={onOpenDatasetStudio}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-200 transition-all hover:border-sky-400/55 hover:bg-sky-500/20 hover:shadow-[0_0_18px_-4px_rgba(56,189,248,0.45)] active:scale-[0.98]"
          >
            <Database className="h-3.5 w-3.5 text-sky-400" />
            <span>Load My CSV</span>
          </button>

          {/* Live PSI Drift Health Badge with Hover Breakdown */}
          <div
            className="relative"
            onMouseEnter={() => setShowPsiTooltip(true)}
            onMouseLeave={() => setShowPsiTooltip(false)}
          >
            <button
              type="button"
              id="psi-drift-badge"
              onClick={() => setShowPsiTooltip((v) => !v)}
              className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${psiConfig.badge}`}
              aria-label="Live PSI Drift Health"
            >
              <PsiIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="text-slate-300/90">PSI:</span>
              <span className="font-semibold">{psiStatus}</span>
              <span className="font-mono-num rounded bg-black/30 px-1.5 py-0.5 text-[11px] font-semibold">
                {psiDrift.toFixed(3)}
              </span>
            </button>

            {showPsiTooltip && (
              <div className="glass-card animate-modal-in absolute right-0 top-full z-40 mt-2 w-64 rounded-xl p-3.5 text-xs">
                <div className="mb-2 flex items-center justify-between border-b border-sky-500/15 pb-2">
                  <span className="flex items-center gap-1.5 font-medium text-slate-200">
                    <Activity className="h-3.5 w-3.5 text-sky-400" />
                    Feature PSI (Last 100 Txns)
                  </span>
                  <span className="font-mono-num text-[11px] text-slate-400">
                    &lt;0.10 OK
                  </span>
                </div>
                <div className="space-y-1.5">
                  {["V14", "V17", "V12", "Amount"].map((feat) => {
                    const val = psiByFeature[feat] ?? 0;
                    const barColor =
                      val >= 0.25
                        ? "bg-rose-500"
                        : val >= 0.1
                        ? "bg-amber-400"
                        : "bg-emerald-400";
                    return (
                      <div key={feat} className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono-num text-slate-300">{feat}</span>
                          <span className="font-mono-num text-slate-200">
                            {val.toFixed(4)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${Math.min(100, (val / 0.35) * 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2.5 text-[10px] leading-relaxed text-slate-400">
                  Healthy &lt; 0.10 · Warning 0.10–0.25 · Drift ≥ 0.25 vs. training baseline.
                </p>
              </div>
            )}
          </div>

          {/* Play / Pause Stream Toggle */}
          <button
            type="button"
            id="stream-toggle-btn"
            onClick={onToggleStream}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.98] ${
              isStreaming
                ? "border-sky-500/35 bg-sky-500/15 text-sky-200 hover:bg-sky-500/20"
                : "border-slate-700 bg-slate-900/80 text-slate-300 hover:border-sky-500/30 hover:text-slate-100"
            }`}
          >
            {isStreaming ? (
              <>
                <Pause className="h-3.5 w-3.5 text-sky-400" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 text-emerald-400" />
                <span>Resume</span>
              </>
            )}
          </button>

          {/* Speed Selector */}
          <div
            className="inline-flex items-center rounded-lg border border-sky-500/20 bg-[#0B1120] p-0.5"
            role="group"
            aria-label="Stream Speed Selector"
          >
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                id={`speed-btn-${s}x`}
                onClick={() => onChangeSpeed(s)}
                className={`font-mono-num rounded-md px-2.5 py-1 text-xs font-semibold transition-all ${
                  speed === s
                    ? "bg-sky-500/20 text-sky-300 shadow-[inset_0_1px_0_rgba(56,189,248,0.3)]"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {s}x
              </button>
            ))}
          </div>

          {/* Glowing Shimmer Simulate Fraud Attack CTA */}
          <button
            type="button"
            id="simulate-fraud-btn"
            onClick={onSimulateFraud}
            disabled={isInjecting}
            className="btn-shimmer inline-flex items-center gap-2 rounded-lg border border-rose-400/55 bg-gradient-to-r from-rose-600 to-rose-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-attack-glow transition-all hover:from-rose-500 hover:to-rose-400 hover:shadow-[0_0_32px_-2px_rgba(244,63,94,0.8)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Zap className={`h-3.5 w-3.5 ${isInjecting ? "animate-spin" : ""}`} />
            <span>{isInjecting ? "Injecting..." : "Simulate Fraud Attack"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

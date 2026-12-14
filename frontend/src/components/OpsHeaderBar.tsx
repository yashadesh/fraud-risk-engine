"use client";

import React from "react";
import {
  Activity,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Target,
} from "lucide-react";
import type { CurrencyCode, MicroserviceHealth } from "@/types/command-center";
import { AnimatedNumber } from "./AnimatedNumber";

interface OpsHeaderBarProps {
  isStreaming: boolean;
  health: MicroserviceHealth | null;
  avgLatencyMs: number;
  totalScored: number;
  blockedCount: number;
  flag2faCount: number;
  catchRatePct: number | null;
  caughtFrauds: number;
  seenFrauds: number;
  currency: CurrencyCode;
  onChangeCurrency: (c: CurrencyCode) => void;
}

export function OpsHeaderBar({
  isStreaming,
  health,
  avgLatencyMs,
  totalScored,
  blockedCount,
  flag2faCount,
  catchRatePct,
  caughtFrauds,
  seenFrauds,
  currency,
  onChangeCurrency,
}: OpsHeaderBarProps) {
  const isHealthy = health?.status === "healthy";

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#050816]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Title & Live Radar Emblem */}
        <div className="flex items-center gap-3">
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/10 text-sky-400 shadow-[inset_0_1px_0_rgba(56,189,248,0.28)]">
            {isStreaming ? (
              <span
                className="animate-radar-spin pointer-events-none absolute inset-0 rounded-xl opacity-65"
                style={{
                  background:
                    "conic-gradient(from 0deg, transparent 0deg, transparent 265deg, rgba(56,189,248,0.55) 360deg)",
                }}
              />
            ) : null}
            <ShieldCheck className="relative z-10 h-5 w-5" />
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-slate-50 sm:text-base">
                SentinelPay{" "}
                <span className="font-mono-num text-sky-400">{"//"}</span>{" "}
                Real-Time Fraud Risk Engine
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                  isHealthy
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-rose-500/35 bg-rose-500/10 text-rose-300"
                }`}
              >
                <span className="relative flex h-1.5 w-1.5">
                  {isHealthy && isStreaming ? (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  ) : null}
                  <span
                    className={`relative inline-flex h-1.5 w-1.5 rounded-full ${
                      isHealthy ? "bg-emerald-400" : "bg-rose-400"
                    }`}
                  />
                </span>
                {isHealthy ? (isStreaming ? "Live Stream" : "Standby") : "Offline"}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Card Authorization Command Console · LightGBM + TreeSHAP
              {health ? (
                <span className="ml-1.5 font-mono-num text-slate-500">
                  · {health.feature_count} features ·{" "}
                  {health.test_sample_rows.toLocaleString()} holdout rows
                </span>
              ) : null}
            </p>
          </div>
        </div>

        {/* Live Telemetry Pills + Currency Switch + On-Duty Fraud Analyst */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Pill 1: Avg Inference Latency */}
          <div
            id="pill-avg-latency"
            className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 backdrop-blur-md"
          >
            <Clock className="h-3.5 w-3.5 text-sky-400" />
            <div className="flex items-baseline gap-1.5">
              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Latency
              </span>
              <span className="font-mono-num text-xs font-bold text-sky-300">
                {avgLatencyMs > 0 ? (
                  <>
                    <AnimatedNumber
                      value={avgLatencyMs}
                      duration={260}
                      formatter={(v) => v.toFixed(1)}
                    />
                    <span className="ml-0.5 text-[10px] font-medium text-slate-400">
                      ms
                    </span>
                  </>
                ) : (
                  "—"
                )}
              </span>
            </div>
          </div>

          {/* Pill 2: Total Scored */}
          <div
            id="pill-total-scored"
            className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 backdrop-blur-md"
          >
            <Activity className="h-3.5 w-3.5 text-sky-400" />
            <div className="flex items-baseline gap-1.5">
              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Scored
              </span>
              <AnimatedNumber
                value={totalScored}
                duration={240}
                formatter={(v) => Math.round(v).toLocaleString()}
                className="font-mono-num text-xs font-bold text-slate-100"
              />
            </div>
          </div>

          {/* Pill 3: Blocked / 2FA Count */}
          <div
            id="pill-blocked-2fa"
            className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 backdrop-blur-md"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
            <div className="flex items-baseline gap-1.5">
              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Block / 2FA
              </span>
              <span className="font-mono-num text-xs font-bold">
                <AnimatedNumber
                  value={blockedCount}
                  duration={240}
                  formatter={(v) => String(Math.round(v))}
                  className="text-rose-400"
                />
                <span className="mx-1 text-slate-600">/</span>
                <AnimatedNumber
                  value={flag2faCount}
                  duration={240}
                  formatter={(v) => String(Math.round(v))}
                  className="text-amber-400"
                />
              </span>
            </div>
          </div>

          {/* Pill 4: Fraud Catch Rate */}
          <div
            id="pill-catch-rate"
            className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 backdrop-blur-md"
            title="Recall across confirmed ground-truth frauds seen in this session"
          >
            <Target className="h-3.5 w-3.5 text-emerald-400" />
            <div className="flex items-baseline gap-1.5">
              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Catch Rate
              </span>
              <span className="font-mono-num text-xs font-bold text-emerald-400">
                {catchRatePct !== null ? (
                  <AnimatedNumber
                    value={catchRatePct}
                    duration={320}
                    formatter={(v) => `${v.toFixed(1)}%`}
                  />
                ) : (
                  "—"
                )}
              </span>
              {seenFrauds > 0 ? (
                <span className="font-mono-num text-[10px] text-slate-400">
                  ({caughtFrauds}/{seenFrauds})
                </span>
              ) : null}
            </div>
          </div>

          {/* Currency Toggle (INR / USD) */}
          <div
            className="inline-flex items-center rounded-lg border border-slate-800 bg-slate-900/80 p-0.5"
            role="group"
            aria-label="Display Currency"
          >
            {(["INR", "USD"] as CurrencyCode[]).map((code) => (
              <button
                key={code}
                type="button"
                id={`currency-btn-${code.toLowerCase()}`}
                onClick={() => onChangeCurrency(code)}
                className={`font-mono-num rounded-md px-2 py-1 text-[11px] font-semibold transition-all ${
                  currency === code
                    ? "bg-sky-500/20 text-sky-300 shadow-[inset_0_1px_0_rgba(56,189,248,0.3)]"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {code === "INR" ? "₹ INR" : "$ USD"}
              </button>
            ))}
          </div>

          {/* On-Duty Fraud Analyst Console Profile (Real Photography) */}
          <div
            id="analyst-console-badge"
            className="hidden items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/85 py-1 pl-1.5 pr-2.5 xl:flex"
            title="On-Duty Senior Fraud Operations Lead — SOC Mumbai"
          >
            <div className="relative h-7 w-7 shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/analyst-avatar.jpg"
                alt="Vikram Rao — Lead Fraud Risk Analyst"
                className="h-7 w-7 rounded-full border border-sky-400/40 object-cover"
              />
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#050816] bg-emerald-400" />
            </div>
            <div className="leading-tight">
              <div className="text-[11px] font-semibold text-slate-100">
                V. Rao · SOC Lead
              </div>
              <div className="font-mono-num text-[9px] text-sky-300/90">
                DESK BOM-01
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

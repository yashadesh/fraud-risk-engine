"use client";

import React from "react";
import {
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Zap,
} from "lucide-react";
import type { MicroserviceHealth } from "@/types/command-center";
import { AnimatedNumber } from "./AnimatedNumber";

interface ControlPanelProps {
  isStreaming: boolean;
  onToggleStream: () => void;
  onSimulateFraud: () => void;
  isSimulatingFraud: boolean;
  stepUpThreshold: number;
  blockThreshold: number;
  onChangeStepUp: (val: number) => void;
  onChangeBlock: (val: number) => void;
  onResetThresholds: () => void;
  approvedCount: number;
  flag2faCount: number;
  blockedCount: number;
  health: MicroserviceHealth | null;
}

export function ControlPanel({
  isStreaming,
  onToggleStream,
  onSimulateFraud,
  isSimulatingFraud,
  stepUpThreshold,
  blockThreshold,
  onChangeStepUp,
  onChangeBlock,
  onResetThresholds,
  approvedCount,
  flag2faCount,
  blockedCount,
  health,
}: ControlPanelProps) {
  const approvePct = Math.round(stepUpThreshold * 100);
  const stepUpPct = Math.max(1, Math.round((blockThreshold - stepUpThreshold) * 100));
  const blockPct = Math.max(1, 100 - approvePct - stepUpPct);
  const total = approvedCount + flag2faCount + blockedCount;

  // SVG mini-ring segments for session distribution
  const circumference = 2 * Math.PI * 18;
  const approveRatio = total > 0 ? approvedCount / total : 1;
  const flagRatio = total > 0 ? flag2faCount / total : 0;
  const blockRatio = total > 0 ? blockedCount / total : 0;

  return (
    <aside
      aria-label="Stream Controls and Dynamic Policy Thresholds"
      className="flex flex-col gap-3.5"
    >
      {/* Stream Controls Card with Real SOC Operations Photography Header */}
      <div className="animate-fade-up overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70 backdrop-blur-md shadow-glass">
        {/* Photographic SOC Operations Banner */}
        <div className="relative h-[74px] w-full overflow-hidden border-b border-slate-800/90">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/ops-center.jpg"
            alt="Bank Fraud Operations Control Room"
            className="h-full w-full object-cover object-center brightness-90"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(5,8,22,0.35) 0%, rgba(5,8,22,0.88) 100%)",
            }}
          />
          <div className="absolute inset-x-3.5 bottom-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio
                className={`h-4 w-4 ${
                  isStreaming ? "animate-pulse text-sky-400" : "text-slate-400"
                }`}
              />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-white">
                Tactical Stream Deck
              </h2>
            </div>
            <span className="font-mono-num rounded border border-slate-700/80 bg-[#050816]/85 px-2 py-0.5 text-[10px] text-sky-300">
              1.5s poll
            </span>
          </div>
        </div>

        <div className="p-3.5">
          <div className="space-y-2">
            {/* Start / Pause Live Stream Button */}
            <button
              type="button"
              id="toggle-stream-btn"
              onClick={onToggleStream}
              className={`flex w-full items-center justify-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-semibold transition-all active:scale-[0.98] ${
                isStreaming
                  ? "border-sky-500/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25"
                  : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
              }`}
            >
              {isStreaming ? (
                <>
                  <Pause className="h-4 w-4 text-sky-400" />
                  <span>Pause Stream</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 text-emerald-400" />
                  <span>Start Live Stream</span>
                </>
              )}
            </button>

            {/* Prominent Red Simulate Fraud Attack Button */}
            <button
              type="button"
              id="simulate-attack-btn"
              onClick={onSimulateFraud}
              disabled={isSimulatingFraud}
              className="btn-shimmer flex w-full items-center justify-center gap-2 rounded-lg border border-rose-400/60 bg-gradient-to-r from-rose-600 to-rose-500 px-3.5 py-2.5 text-xs font-semibold text-white shadow-attack-glow transition-all hover:from-rose-500 hover:to-rose-400 hover:shadow-[0_0_30px_-2px_rgba(244,63,94,0.8)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Zap className={`h-4 w-4 ${isSimulatingFraud ? "animate-spin" : ""}`} />
              <span>
                {isSimulatingFraud ? "Injecting Attack..." : "Simulate Fraud Attack"}
              </span>
            </button>
          </div>

          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400">
            Streams real holdout card authorizations from{" "}
            <code className="font-mono-num text-[10px] text-sky-300">
              /api/v1/stream/next
            </code>{" "}
            or injects confirmed fraud vectors on demand.
          </p>
        </div>
      </div>

      {/* Dynamic Policy Thresholds Card */}
      <div
        className="animate-fade-up rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 backdrop-blur-md shadow-glass"
        style={{ animationDelay: "60ms" }}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-sky-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Policy Thresholds
            </h2>
          </div>
          <button
            type="button"
            id="reset-thresholds-btn"
            onClick={onResetThresholds}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-950/60 px-2 py-1 text-[10px] font-medium text-slate-300 transition-colors hover:border-sky-500/40 hover:text-sky-200"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>

        {/* One-Click Analyst Risk Posture Presets */}
        <div className="mb-3 grid grid-cols-3 gap-1.5">
          {[
            {
              id: "preset-strict-btn",
              label: "Strict",
              step: 0.18,
              block: 0.55,
            },
            {
              id: "preset-balanced-btn",
              label: "Balanced",
              step: 0.3,
              block: 0.75,
            },
            {
              id: "preset-lenient-btn",
              label: "Peak Sales",
              step: 0.45,
              block: 0.88,
            },
          ].map((p) => {
            const active =
              Math.abs(stepUpThreshold - p.step) < 0.005 &&
              Math.abs(blockThreshold - p.block) < 0.005;
            return (
              <button
                key={p.id}
                id={p.id}
                type="button"
                onClick={() => {
                  onChangeStepUp(p.step);
                  onChangeBlock(p.block);
                }}
                className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition-all ${
                  active
                    ? "border-sky-400/50 bg-sky-500/15 text-sky-200"
                    : "border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-3.5">
          {/* Slider 1: 2FA Step-Up Threshold */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="slider-step-up"
                className="flex items-center gap-2 font-medium text-slate-200"
              >
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                2FA Step-Up
              </label>
              <span
                id="val-step-up"
                className="font-mono-num rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-xs font-bold text-amber-300"
              >
                {stepUpThreshold.toFixed(2)}
              </span>
            </div>
            <input
              id="slider-step-up"
              type="range"
              min={0.05}
              max={0.7}
              step={0.01}
              value={stepUpThreshold}
              onChange={(e) => {
                const next = parseFloat(e.target.value);
                onChangeStepUp(Math.min(next, Number((blockThreshold - 0.04).toFixed(2))));
              }}
              className="sentinel-slider sentinel-slider-amber w-full"
            />
            <div className="flex justify-between font-mono-num text-[10px] text-slate-500">
              <span>0.05</span>
              <span>Default 0.30</span>
              <span>0.70</span>
            </div>
          </div>

          {/* Slider 2: Hard Block Threshold */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="slider-hard-block"
                className="flex items-center gap-2 font-medium text-slate-200"
              >
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                Hard Block
              </label>
              <span
                id="val-hard-block"
                className="font-mono-num rounded-md border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-xs font-bold text-rose-300"
              >
                {blockThreshold.toFixed(2)}
              </span>
            </div>
            <input
              id="slider-hard-block"
              type="range"
              min={0.35}
              max={0.99}
              step={0.01}
              value={blockThreshold}
              onChange={(e) => {
                const next = parseFloat(e.target.value);
                onChangeBlock(Math.max(next, Number((stepUpThreshold + 0.04).toFixed(2))));
              }}
              className="sentinel-slider sentinel-slider-rose w-full"
            />
            <div className="flex justify-between font-mono-num text-[10px] text-slate-500">
              <span>0.35</span>
              <span>Default 0.75</span>
              <span>0.99</span>
            </div>
          </div>

          {/* 3-Tier Visual Spectrum */}
          <div className="space-y-1.5 pt-0.5">
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-950 ring-1 ring-slate-800">
              <div
                className="bg-emerald-500/85 transition-all duration-150"
                style={{ width: `${approvePct}%` }}
                title={`APPROVE (< ${stepUpThreshold.toFixed(2)})`}
              />
              <div
                className="bg-amber-500/90 transition-all duration-150"
                style={{ width: `${stepUpPct}%` }}
                title={`FLAG_2FA (${stepUpThreshold.toFixed(2)} - ${blockThreshold.toFixed(2)})`}
              />
              <div
                className="bg-rose-500/95 transition-all duration-150"
                style={{ width: `${blockPct}%` }}
                title={`HARD_BLOCK (>= ${blockThreshold.toFixed(2)})`}
              />
            </div>
            <div className="flex items-center justify-between font-mono-num text-[10px]">
              <span className="text-emerald-400">
                PASS &lt;{(stepUpThreshold * 100).toFixed(0)}%
              </span>
              <span className="text-amber-300">2FA</span>
              <span className="text-rose-400">
                BLOCK ≥{(blockThreshold * 100).toFixed(0)}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Live Decision Distribution & Donut Graphic */}
      <div
        className="animate-fade-up rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 backdrop-blur-md shadow-glass"
        style={{ animationDelay: "120ms" }}
      >
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-sky-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Session Distribution
            </h2>
          </div>

          {/* Animated SVG Decision Split Ring */}
          <div className="flex items-center gap-2">
            <svg className="h-7 w-7 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
              <circle
                cx="22"
                cy="22"
                r="18"
                fill="none"
                stroke="#1E293B"
                strokeWidth="5"
              />
              <circle
                cx="22"
                cy="22"
                r="18"
                fill="none"
                stroke="#10B981"
                strokeWidth="5"
                strokeDasharray={`${approveRatio * circumference} ${circumference}`}
                strokeDashoffset={0}
              />
              <circle
                cx="22"
                cy="22"
                r="18"
                fill="none"
                stroke="#F59E0B"
                strokeWidth="5"
                strokeDasharray={`${flagRatio * circumference} ${circumference}`}
                strokeDashoffset={-approveRatio * circumference}
              />
              <circle
                cx="22"
                cy="22"
                r="18"
                fill="none"
                stroke="#F43F5E"
                strokeWidth="5"
                strokeDasharray={`${blockRatio * circumference} ${circumference}`}
                strokeDashoffset={-(approveRatio + flagRatio) * circumference}
              />
            </svg>
            <span className="font-mono-num text-[11px] text-slate-400">
              {total} txns
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-2 py-2">
            <AnimatedNumber
              value={approvedCount}
              duration={260}
              formatter={(v) => String(Math.round(v))}
              className="font-mono-num block text-base font-bold text-emerald-400"
            />
            <div className="text-[10px] font-medium text-emerald-300/80">
              APPROVE
            </div>
          </div>
          <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.06] px-2 py-2">
            <AnimatedNumber
              value={flag2faCount}
              duration={260}
              formatter={(v) => String(Math.round(v))}
              className="font-mono-num block text-base font-bold text-amber-300"
            />
            <div className="text-[10px] font-medium text-amber-300/80">
              FLAG_2FA
            </div>
          </div>
          <div className="rounded-lg border border-rose-500/25 bg-rose-500/[0.08] px-2 py-2">
            <AnimatedNumber
              value={blockedCount}
              duration={260}
              formatter={(v) => String(Math.round(v))}
              className="font-mono-num block text-base font-bold text-rose-400"
            />
            <div className="text-[10px] font-medium text-rose-300/80">
              HARD_BLOCK
            </div>
          </div>
        </div>

        {health ? (
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-800/80 pt-2 font-mono-num text-[10px] text-slate-400">
            <span>ML Artifacts Ready</span>
            <span className="text-emerald-400">
              {Object.values(health.artifacts).filter(Boolean).length}/5 OK
            </span>
          </div>
        ) : null}
      </div>
    </aside>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronRight,
  Download,
  Flame,
  Radio,
  Search,
} from "lucide-react";
import { formatCurrency } from "@/lib/api";
import type { DecisionType, ScoredTransaction } from "@/types/fraud";

interface LiveTransactionTapeProps {
  transactions: ScoredTransaction[];
  selectedId: string | null;
  onSelectTransaction: (txn: ScoredTransaction) => void;
  t2fa: number;
  tBlock: number;
  velocity1m: number;
}

type FilterOption = "ALL" | DecisionType;

const DECISION_STYLES: Record<
  DecisionType,
  { pill: string; bar: string; label: string }
> = {
  APPROVED: {
    pill: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    bar: "bg-emerald-500",
    label: "APPROVED",
  },
  STEP_UP_2FA: {
    pill: "border-amber-500/35 bg-amber-500/12 text-amber-300",
    bar: "bg-amber-500",
    label: "STEP_UP_2FA",
  },
  BLOCKED: {
    pill: "border-rose-500/40 bg-rose-500/15 text-rose-300",
    bar: "bg-rose-500",
    label: "BLOCKED",
  },
};

export function LiveTransactionTape({
  transactions,
  selectedId,
  onSelectTransaction,
  t2fa,
  tBlock,
  velocity1m,
}: LiveTransactionTapeProps) {
  const [filter, setFilter] = useState<FilterOption>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((t) => {
      if (filter !== "ALL" && t.decision !== filter) return false;
      if (!q) return true;
      const topFeat = t.top_shap_features[0]?.feature.toLowerCase() ?? "";
      return (
        t.transaction_id.toLowerCase().includes(q) ||
        t.decision.toLowerCase().includes(q) ||
        topFeat.includes(q)
      );
    });
  }, [transactions, filter, searchQuery]);

  const counts = useMemo(() => {
    let approved = 0;
    let stepUp = 0;
    let blocked = 0;
    for (const t of transactions) {
      if (t.decision === "APPROVED") approved++;
      else if (t.decision === "STEP_UP_2FA") stepUp++;
      else blocked++;
    }
    return { approved, stepUp, blocked };
  }, [transactions]);

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const headers = [
      "transaction_id",
      "timestamp",
      "amount_inr",
      "risk_score",
      "decision",
      "top_shap_feature",
      "top_shap_value",
      "latency_ms",
      "velocity_1m",
      "psi_drift",
    ];
    const rows = filtered.map((t) => [
      t.transaction_id,
      t.timestamp,
      t.amount.toFixed(2),
      t.risk_score.toFixed(4),
      t.decision,
      t.top_shap_features[0]?.feature ?? "",
      t.top_shap_features[0]?.shap_value.toFixed(4) ?? "",
      t.latency_ms.toFixed(2),
      String(t.velocity_1m),
      t.psi_drift.toFixed(4),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sentinelpay_audit_${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="glass-card animate-fade-up flex h-[600px] flex-col overflow-hidden rounded-xl">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-sky-500/15 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Radio className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            Live Transaction Tape
          </h2>
          <span className="font-mono-num rounded-md border border-sky-500/20 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300">
            {velocity1m} txns/60s
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Txn Search */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter ID / feature..."
              className="font-mono-num w-36 rounded-md border border-slate-700/80 bg-slate-900/80 py-1 pl-7 pr-2 text-[11px] text-slate-200 placeholder-slate-500 outline-none transition-colors focus:border-sky-400/50"
            />
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { key: "ALL", label: `All (${transactions.length})` },
                { key: "BLOCKED", label: `Blocked (${counts.blocked})` },
                { key: "STEP_UP_2FA", label: `2FA (${counts.stepUp})` },
                { key: "APPROVED", label: `Approved (${counts.approved})` },
              ] as { key: FilterOption; label: string }[]
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`font-mono-num rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                  filter === item.key
                    ? "border border-sky-400/40 bg-sky-500/15 text-sky-200"
                    : "border border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Export Audit CSV */}
          <button
            type="button"
            id="export-audit-btn"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            title="Export live scored audit log as CSV"
            className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900/80 px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-sky-400/40 hover:text-sky-200 disabled:opacity-40"
          >
            <Download className="h-3 w-3" />
            <span className="hidden sm:inline">CSV</span>
          </button>
        </div>
      </div>

      {/* Table Body */}
      <div className="flex-1 overflow-auto">
        <table className="w-full min-w-[740px] border-collapse text-left">
          <thead className="sticky top-0 z-10 border-b border-sky-500/15 bg-[#080E1E]/95 text-[11px] font-medium uppercase tracking-wider text-slate-400 backdrop-blur-md">
            <tr>
              <th className="px-4 py-2.5">Txn ID</th>
              <th className="px-3 py-2.5 text-right">Amount (₹)</th>
              <th className="px-3 py-2.5 text-right">Velocity</th>
              <th className="w-[155px] px-3 py-2.5">Risk Score</th>
              <th className="px-3 py-2.5">Decision</th>
              <th className="px-3 py-2.5">Top SHAP Driver</th>
              <th className="px-4 py-2.5 text-right">Latency</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 text-xs">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-16 text-center text-slate-400">
                  <div className="mx-auto flex max-w-xs flex-col items-center gap-2">
                    <Search className="h-5 w-5 text-slate-500" />
                    <p className="text-sm font-medium text-slate-300">
                      {transactions.length === 0
                        ? "Awaiting transactions..."
                        : "No matching transactions"}
                    </p>
                    <p className="text-xs text-slate-500">
                      {transactions.length === 0
                        ? "Press Resume or click Simulate Fraud Attack to inspect real-time LightGBM + SHAP scoring."
                        : "Clear your filter or search term to view the live tape."}
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              filtered.map((txn) => {
                const style = DECISION_STYLES[txn.decision];
                const topDriver = txn.top_shap_features[0];
                const isSelected = selectedId === txn.transaction_id;
                const scorePct = Math.max(0, Math.min(100, txn.risk_score * 100));

                return (
                  <tr
                    key={txn.transaction_id}
                    onClick={() => onSelectTransaction(txn)}
                    className={`group cursor-pointer transition-colors ${
                      txn.is_injected
                        ? "animate-attack-enter bg-rose-500/[0.06] hover:bg-rose-500/[0.14]"
                        : "animate-row-enter hover:bg-sky-500/[0.08]"
                    } ${
                      isSelected
                        ? "bg-sky-500/[0.15] ring-1 ring-inset ring-sky-400/45"
                        : ""
                    }`}
                  >
                    {/* Txn ID */}
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        {txn.is_injected ? (
                          <span className="relative flex h-2 w-2 shrink-0">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-80" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
                          </span>
                        ) : null}
                        <span className="font-mono-num font-semibold text-slate-100">
                          {txn.transaction_id}
                        </span>
                        {txn.is_injected ? (
                          <span className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-200">
                            <Flame className="h-2.5 w-2.5" />
                            Attack
                          </span>
                        ) : null}
                      </div>
                    </td>

                    {/* Amount */}
                    <td className="font-mono-num whitespace-nowrap px-3 py-2.5 text-right font-medium text-slate-100">
                      {formatCurrency(txn.amount)}
                    </td>

                    {/* Velocity */}
                    <td className="font-mono-num whitespace-nowrap px-3 py-2.5 text-right text-slate-400">
                      {txn.velocity_1m}/m
                    </td>

                    {/* Risk Score Bar */}
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`font-mono-num w-11 text-right font-semibold ${
                            txn.decision === "BLOCKED"
                              ? "text-rose-400"
                              : txn.decision === "STEP_UP_2FA"
                              ? "text-amber-300"
                              : "text-emerald-400"
                          }`}
                        >
                          {txn.risk_score.toFixed(3)}
                        </span>
                        <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-slate-800/95">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${style.bar}`}
                            style={{ width: `${Math.max(3, scorePct)}%` }}
                          />
                          <div
                            className="absolute inset-y-0 w-[1.5px] bg-amber-300/70"
                            style={{ left: `${t2fa * 100}%` }}
                            title={`2FA Threshold (${t2fa.toFixed(2)})`}
                          />
                          <div
                            className="absolute inset-y-0 w-[1.5px] bg-rose-300/80"
                            style={{ left: `${tBlock * 100}%` }}
                            title={`Block Threshold (${tBlock.toFixed(2)})`}
                          />
                        </div>
                      </div>
                    </td>

                    {/* Decision Pill */}
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <span
                        className={`font-mono-num inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold tracking-wide ${style.pill}`}
                      >
                        {txn.decision === "BLOCKED" ? (
                          <AlertTriangle className="h-2.5 w-2.5" />
                        ) : null}
                        {style.label}
                      </span>
                    </td>

                    {/* Top SHAP Driver */}
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {topDriver ? (
                        <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-900/85 px-2 py-0.5">
                          <span className="font-mono-num font-semibold text-slate-200">
                            {topDriver.feature}
                          </span>
                          <span
                            className={`font-mono-num text-[11px] font-medium ${
                              topDriver.shap_value >= 0
                                ? "text-rose-400"
                                : "text-emerald-400"
                            }`}
                          >
                            {topDriver.shap_value >= 0 ? "+" : ""}
                            {topDriver.shap_value.toFixed(2)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>

                    {/* Latency */}
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <span className="font-mono-num text-slate-300">
                          {txn.latency_ms.toFixed(1)}ms
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-400" />
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Subtle Footer Hint */}
      <div className="flex items-center justify-between border-t border-sky-500/10 bg-[#070C1A]/80 px-4 py-2 text-[11px] text-slate-400">
        <span>
          Click any transaction row to open the SHAP Attribution &amp; What-If Sandbox Drawer.
        </span>
        <span className="font-mono-num text-slate-500">
          Thresholds: 2FA ≥ {t2fa.toFixed(2)} · Block ≥ {tBlock.toFixed(2)}
        </span>
      </div>
    </div>
  );
}

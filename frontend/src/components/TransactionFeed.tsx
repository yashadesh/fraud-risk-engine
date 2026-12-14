"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Flame,
  MapPin,
  Radio,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { formatMoney } from "@/lib/microservice";
import { cardMetaForTransaction, geoForTransaction } from "@/lib/visuals";
import type {
  CurrencyCode,
  DecisionLabel,
  FeedTransaction,
} from "@/types/command-center";

interface TransactionFeedProps {
  transactions: FeedTransaction[];
  selectedId: string | null;
  onSelectTransaction: (tx: FeedTransaction) => void;
  onClearFeed: () => void;
  stepUpThreshold: number;
  blockThreshold: number;
  currency: CurrencyCode;
  isStreaming: boolean;
}

type FilterTab = "ALL" | DecisionLabel;

const DECISION_STYLE: Record<
  DecisionLabel,
  { badge: string; bar: string; text: string }
> = {
  APPROVE: {
    badge: "border-emerald-500/35 bg-emerald-500/12 text-emerald-300",
    bar: "bg-emerald-500",
    text: "text-emerald-400",
  },
  FLAG_2FA: {
    badge: "border-amber-500/35 bg-amber-500/12 text-amber-300",
    bar: "bg-amber-500",
    text: "text-amber-300",
  },
  HARD_BLOCK: {
    badge: "border-rose-500/45 bg-rose-500/15 text-rose-300",
    bar: "bg-rose-500",
    text: "text-rose-400",
  },
};

export function TransactionFeed({
  transactions,
  selectedId,
  onSelectTransaction,
  onClearFeed,
  stepUpThreshold,
  blockThreshold,
  currency,
  isStreaming,
}: TransactionFeedProps) {
  const [filter, setFilter] = useState<FilterTab>("ALL");

  const filtered = useMemo(() => {
    if (filter === "ALL") return transactions;
    return transactions.filter((t) => t.decision === filter);
  }, [transactions, filter]);

  const counts = useMemo(() => {
    let approve = 0;
    let flag2fa = 0;
    let block = 0;
    for (const t of transactions) {
      if (t.decision === "APPROVE") approve++;
      else if (t.decision === "FLAG_2FA") flag2fa++;
      else block++;
    }
    return { approve, flag2fa, block };
  }, [transactions]);

  return (
    <section
      aria-label="Live Transaction Feed"
      className="animate-fade-up flex h-[740px] flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70 backdrop-blur-md shadow-glass"
      style={{ animationDelay: "40ms" }}
    >
      {/* Feed Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            {isStreaming ? (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-75" />
            ) : null}
            <span
              className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                isStreaming ? "bg-sky-400" : "bg-slate-600"
              }`}
            />
          </span>
          <h2 className="text-sm font-semibold text-slate-100">
            Live Card Authorization Tape
          </h2>
          <span className="font-mono-num rounded border border-slate-800 bg-[#050816]/80 px-2 py-0.5 text-[10px] text-slate-400">
            {filtered.length} shown
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { key: "ALL", label: `All (${transactions.length})` },
              { key: "HARD_BLOCK", label: `Block (${counts.block})` },
              { key: "FLAG_2FA", label: `2FA (${counts.flag2fa})` },
              { key: "APPROVE", label: `Approve (${counts.approve})` },
            ] as { key: FilterTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.key}
              id={`filter-tab-${tab.key.toLowerCase()}`}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`font-mono-num rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                filter === tab.key
                  ? "border border-sky-400/40 bg-sky-500/15 text-sky-200"
                  : "border border-transparent text-slate-400 hover:bg-slate-800/80 hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}

          {transactions.length > 0 ? (
            <button
              id="clear-feed-btn"
              type="button"
              onClick={onClearFeed}
              title="Clear session feed"
              className="ml-1 rounded-md border border-slate-800 bg-slate-950/60 p-1.5 text-slate-400 transition-colors hover:border-rose-500/40 hover:text-rose-300"
              aria-label="Clear feed"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Scrollable Table */}
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-left">
          <thead className="sticky top-0 z-10 border-b border-slate-800 bg-[#080D1D]/95 text-[10px] font-semibold uppercase tracking-wider text-slate-400 backdrop-blur-md">
            <tr>
              <th className="px-3 py-2.5">Tx / Card & Corridor</th>
              <th className="px-2 py-2.5 text-right">
                Amount ({currency === "INR" ? "₹" : "$"})
              </th>
              <th className="w-[125px] px-2 py-2.5">Risk (%)</th>
              <th className="px-2 py-2.5">Decision</th>
              <th className="px-2 py-2.5 text-right">Latency</th>
              <th className="px-3 py-2.5 text-right">Truth</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-800/70 text-xs">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-20 text-center text-slate-400">
                  <div className="mx-auto flex max-w-xs flex-col items-center gap-2">
                    <Radio className="h-5 w-5 text-sky-400/70" />
                    <p className="text-sm font-medium text-slate-200">
                      {transactions.length === 0
                        ? "Waiting for scored transactions..."
                        : "No transactions match this filter"}
                    </p>
                    <p className="text-xs text-slate-500">
                      {transactions.length === 0
                        ? "Click Start Live Stream or Simulate Fraud Attack in the Control Panel."
                        : "Switch back to All to inspect the live feed."}
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              filtered.map((tx) => {
                const style = DECISION_STYLE[tx.decision];
                const isSelected = selectedId === tx.transaction_id;
                const riskPct = Math.max(0, Math.min(100, tx.fraud_probability * 100));
                const isFraudTruth = tx.actual_class === 1;
                const card = cardMetaForTransaction(tx);
                const geo = geoForTransaction(tx);

                return (
                  <tr
                    key={tx.transaction_id}
                    onClick={() => onSelectTransaction(tx)}
                    className={`cursor-pointer transition-colors ${
                      tx.isSimulatedAttack
                        ? "animate-attack-enter bg-rose-500/[0.07] hover:bg-rose-500/[0.14]"
                        : "animate-row-enter hover:bg-sky-500/[0.08]"
                    } ${
                      isSelected
                        ? "bg-sky-500/[0.14] ring-1 ring-inset ring-sky-400/50"
                        : ""
                    }`}
                  >
                    {/* Tx ID + Masked Card & City Corridor */}
                    <td className="whitespace-nowrap px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        {tx.isSimulatedAttack ? (
                          <span className="relative flex h-2 w-2 shrink-0">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-80" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
                          </span>
                        ) : null}
                        <span className="font-mono-num text-[11px] font-semibold text-slate-100">
                          {tx.transaction_id}
                        </span>
                        {tx.isSimulatedAttack ? (
                          <span className="inline-flex items-center gap-0.5 rounded border border-rose-500/40 bg-rose-500/20 px-1 py-0.5 text-[9px] font-bold uppercase tracking-wide text-rose-200">
                            <Flame className="h-2.5 w-2.5" />
                            SIM
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 font-mono-num text-[10px] text-slate-400">
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <CreditCard className="h-2.5 w-2.5 text-sky-400/80" />
                          {card.network} ••{card.last4}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-slate-500">
                          <MapPin className="h-2.5 w-2.5" />
                          {geo.city}, {geo.country}
                        </span>
                      </div>
                    </td>

                    {/* Amount */}
                    <td className="font-mono-num whitespace-nowrap px-2 py-2 text-right text-[11px] font-medium text-slate-100">
                      <div>{formatMoney(tx.amount, currency)}</div>
                      <div className="text-[9px] text-slate-500">MCC {card.mcc}</div>
                    </td>

                    {/* Risk Score (%) */}
                    <td className="px-2 py-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`font-mono-num w-11 text-right text-[11px] font-semibold ${style.text}`}
                        >
                          {riskPct.toFixed(1)}%
                        </span>
                        <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${style.bar}`}
                            style={{ width: `${Math.max(3, riskPct)}%` }}
                          />
                          <div
                            className="absolute inset-y-0 w-[1.5px] bg-amber-300/80"
                            style={{ left: `${stepUpThreshold * 100}%` }}
                          />
                          <div
                            className="absolute inset-y-0 w-[1.5px] bg-rose-300/85"
                            style={{ left: `${blockThreshold * 100}%` }}
                          />
                        </div>
                      </div>
                    </td>

                    {/* Decision Badge */}
                    <td className="whitespace-nowrap px-2 py-2">
                      <span
                        className={`font-mono-num inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide ${style.badge}`}
                      >
                        {tx.decision === "HARD_BLOCK" ? (
                          <ShieldAlert className="h-2.5 w-2.5" />
                        ) : tx.decision === "FLAG_2FA" ? (
                          <AlertTriangle className="h-2.5 w-2.5" />
                        ) : (
                          <CheckCircle2 className="h-2.5 w-2.5" />
                        )}
                        {tx.decision}
                      </span>
                    </td>

                    {/* Latency */}
                    <td className="font-mono-num whitespace-nowrap px-2 py-2 text-right text-[11px] text-slate-300">
                      {tx.latency_ms.toFixed(1)}ms
                    </td>

                    {/* Ground Truth */}
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {tx.actual_class === null ? (
                        <span className="font-mono-num text-[10px] text-slate-500">
                          N/A
                        </span>
                      ) : isFraudTruth ? (
                        <span className="font-mono-num inline-flex items-center rounded border border-rose-500/45 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-rose-300">
                          FRAUD
                        </span>
                      ) : (
                        <span className="font-mono-num inline-flex items-center rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-slate-300">
                          LEGIT
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer Hint */}
      <div className="flex items-center justify-between border-t border-slate-800 bg-[#070B1A]/85 px-4 py-2 text-[11px] text-slate-400">
        <span>Click any card authorization to inspect 3D card & SHAP attribution.</span>
        <span className="font-mono-num text-slate-500">
          2FA ≥ {stepUpThreshold.toFixed(2)} · Block ≥ {blockThreshold.toFixed(2)}
        </span>
      </div>
    </section>
  );
}

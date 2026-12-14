"use client";

import React, { useState } from "react";
import { Lock, MapPin, ShieldAlert, ShieldCheck, Wifi } from "lucide-react";
import { formatMoney } from "@/lib/microservice";
import {
  cardMetaForTransaction,
  DECISION_HEX,
  DECISION_LABEL,
  geoForTransaction,
  type CardNetwork,
} from "@/lib/visuals";
import type { CurrencyCode, FeedTransaction } from "@/types/command-center";

interface CreditCardVisualizerProps {
  transaction: FeedTransaction;
  currency: CurrencyCode;
  isCardFrozen?: boolean;
}

function NetworkEmblem({ network }: { network: CardNetwork }) {
  if (network === "MASTERCARD") {
    return (
      <div className="flex items-center gap-1" aria-label="Mastercard">
        <span className="relative flex h-4 w-7 items-center">
          <span className="h-4 w-4 rounded-full bg-rose-500/90" />
          <span className="-ml-1.5 h-4 w-4 rounded-full bg-amber-400/90 mix-blend-screen" />
        </span>
        <span className="font-mono-num text-[9px] font-bold tracking-wider text-slate-200">
          MC
        </span>
      </div>
    );
  }
  if (network === "RUPAY") {
    return (
      <div className="flex items-center gap-1" aria-label="RuPay">
        <span className="font-mono-num text-[11px] font-extrabold italic tracking-wider text-slate-100">
          RuPay
        </span>
        <span className="inline-block h-2.5 w-1.5 skew-x-[-18deg] bg-amber-400" />
        <span className="-ml-0.5 inline-block h-2.5 w-1.5 skew-x-[-18deg] bg-emerald-400" />
      </div>
    );
  }
  if (network === "AMEX") {
    return (
      <span className="font-mono-num rounded border border-sky-300/40 bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-extrabold tracking-widest text-sky-100">
        AMEX
      </span>
    );
  }
  return (
    <span className="font-mono-num text-xs font-black italic tracking-wider text-slate-100">
      VISA
    </span>
  );
}

export function CreditCardVisualizer({
  transaction,
  currency,
  isCardFrozen = false,
}: CreditCardVisualizerProps) {
  const [tilt, setTilt] = useState<{ rx: number; ry: number; gx: number; gy: number }>({
    rx: 0,
    ry: 0,
    gx: 50,
    gy: 35,
  });

  const card = cardMetaForTransaction(transaction);
  const geo = geoForTransaction(transaction);
  const accentHex = DECISION_HEX[transaction.decision];
  const statusLabel = isCardFrozen
    ? "CARD FROZEN"
    : DECISION_LABEL[transaction.decision];

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: Number(((0.5 - py) * 11).toFixed(2)),
      ry: Number(((px - 0.5) * 14).toFixed(2)),
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 35 });
  };

  return (
    <div className="card-3d-stage select-none">
      <div
        id="inspector-credit-card"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          transition:
            tilt.rx === 0 && tilt.ry === 0
              ? "transform 420ms cubic-bezier(0.22, 1, 0.36, 1)"
              : "transform 70ms linear",
          boxShadow: `0 16px 34px -14px rgba(2, 6, 23, 0.95), 0 0 24px -10px ${accentHex}66`,
        }}
        className="relative h-[146px] w-full overflow-hidden rounded-xl border border-slate-700/80 bg-slate-950"
      >
        {/* Real Brushed Titanium Credit Card Photograph (with authentic gold EMV chip on left) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/card-face.jpg"
          alt="SentinelPay Titanium Credit Card with EMV Chip"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover brightness-[0.94] contrast-[1.06]"
        />

        {/* Subtle Top/Bottom Vignette for crisp embossed text legibility while keeping the real gold chip uncovered */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(5,8,22,0.52) 0%, rgba(5,8,22,0.06) 36%, rgba(5,8,22,0.18) 60%, rgba(5,8,22,0.76) 100%)",
          }}
        />

        {/* Interactive Cursor Glare + Holographic Foil Sheen */}
        <div
          className="pointer-events-none absolute inset-0 opacity-60 transition-opacity"
          style={{
            background: `radial-gradient(240px circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.17), transparent 65%)`,
          }}
        />
        <div className="card-holo-foil pointer-events-none absolute inset-0 opacity-55" />

        {/* Animated Biometric / EMV Laser Scan Beam triggered on every selected transaction */}
        <div
          key={`scan-${transaction.transaction_id}`}
          className="animate-scan-beam pointer-events-none absolute inset-x-0 h-[2px]"
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${accentHex} 50%, transparent 100%)`,
            boxShadow: `0 0 14px 2px ${accentHex}`,
          }}
        />

        {/* Card Overlay Content */}
        <div className="relative z-10 flex h-full flex-col justify-between px-3.5 py-2.5">
          {/* Top Row: Issuer Brand + Live Status Pill */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-sky-300" />
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-200/95">
                SentinelPay Titanium
              </span>
            </div>

            <span
              className="font-mono-num inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold tracking-wider backdrop-blur-md"
              style={{
                borderColor: isCardFrozen ? "rgba(56,189,248,0.55)" : `${accentHex}70`,
                backgroundColor: isCardFrozen ? "rgba(14,165,233,0.22)" : `${accentHex}24`,
                color: isCardFrozen ? "#BAE6FD" : "#F8FAFC",
              }}
            >
              {isCardFrozen ? (
                <Lock className="h-2.5 w-2.5 text-sky-300" />
              ) : transaction.decision === "HARD_BLOCK" ? (
                <ShieldAlert className="h-2.5 w-2.5 text-rose-300" />
              ) : (
                <Wifi className="h-2.5 w-2.5 rotate-90 text-emerald-300" />
              )}
              {statusLabel}
            </span>
          </div>

          {/* Middle Right Row (leaves left gold EMV chip in /images/card-face.jpg completely unobstructed!) */}
          <div className="flex items-center justify-end">
            <div className="rounded-lg border border-slate-700/60 bg-[#050816]/70 px-2.5 py-1 text-right backdrop-blur-sm">
              <div className="text-[8px] font-semibold uppercase tracking-widest text-slate-400">
                Auth Amount · {card.channel}
              </div>
              <div className="font-mono-num text-sm font-bold tracking-tight text-white">
                {formatMoney(transaction.amount, currency)}
              </div>
            </div>
          </div>

          {/* Bottom Row: Embossed Masked PAN + Holder / Corridor / Network */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-mono-num text-xs font-semibold tracking-[0.2em] text-slate-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                {card.bin} •••• •••• {card.last4}
              </span>
              <span className="font-mono-num text-[10px] text-slate-300">
                EXP {card.expiry}
              </span>
            </div>

            <div className="flex items-center justify-between text-[10px]">
              <div className="flex min-w-0 items-center gap-2">
                <span className="font-mono-num truncate font-semibold tracking-wider text-slate-200">
                  {card.holder}
                </span>
                <span className="inline-flex items-center gap-0.5 truncate text-[9px] text-sky-300/90">
                  <MapPin className="h-2.5 w-2.5 shrink-0" />
                  {geo.city}, {geo.country}
                </span>
              </div>
              <NetworkEmblem network={card.network} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Database,
  FileSpreadsheet,
  FolderOpen,
  Loader2,
  RefreshCw,
  Terminal,
  UploadCloud,
  X,
} from "lucide-react";
import {
  fetchDatasetStatus,
  retrainFromDataDir,
  uploadCsvFilesWithProgress,
} from "@/lib/api";
import type { DatasetStatusResponse, RetrainResponse } from "@/types/fraud";

interface DatasetStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onModelReloaded: (res: RetrainResponse) => void;
}

export function DatasetStudioModal({
  isOpen,
  onClose,
  onModelReloaded,
}: DatasetStudioModalProps) {
  const [status, setStatus] = useState<DatasetStatusResponse | null>(null);
  const [activeTab, setActiveTab] = useState<"upload" | "manual">("upload");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [replaceExisting, setReplaceExisting] = useState<boolean>(true);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [uploadPct, setUploadPct] = useState<number>(0);
  const [phase, setPhase] = useState<"idle" | "uploading" | "training" | "done">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<RetrainResponse["summary"] | null>(null);
  const [copiedCmd, setCopiedCmd] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshStatus = async () => {
    try {
      const data = await fetchDatasetStatus();
      setStatus(data);
    } catch {
      setErrorMsg("Could not fetch dataset status from FastAPI backend.");
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setPhase("idle");
    setUploadPct(0);
    refreshStatus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && phase !== "uploading" && phase !== "training") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose, phase]);

  if (!isOpen) return null;

  const isBusy = phase === "uploading" || phase === "training";
  const cliCommand = `./scripts/load_my_csv.sh /path/to/your_creditcard.csv`;

  const handleFilesSelected = (list: FileList | null) => {
    if (!list) return;
    const csvs = Array.from(list).filter((f) =>
      f.name.toLowerCase().endsWith(".csv")
    );
    if (csvs.length === 0) {
      setErrorMsg("Please select one or more .csv files.");
      return;
    }
    setErrorMsg(null);
    setSelectedFiles(csvs);
  };

  const handleUploadAndTrain = async () => {
    if (selectedFiles.length === 0) return;
    setErrorMsg(null);
    setUploadPct(0);
    setPhase("uploading");
    try {
      const result = await uploadCsvFilesWithProgress(
        selectedFiles,
        replaceExisting,
        (pct, nextPhase) => {
          setUploadPct(pct);
          setPhase(nextPhase);
        }
      );
      setLastSummary(result.summary);
      setPhase("done");
      setSelectedFiles([]);
      await refreshStatus();
      onModelReloaded(result);
    } catch (err) {
      setPhase("idle");
      setErrorMsg(err instanceof Error ? err.message : "Upload & retrain failed.");
    }
  };

  const handleRescanAndRetrain = async () => {
    setErrorMsg(null);
    setPhase("training");
    try {
      const result = await retrainFromDataDir();
      setLastSummary(result.summary);
      setPhase("done");
      await refreshStatus();
      onModelReloaded(result);
    } catch (err) {
      setPhase("idle");
      setErrorMsg(err instanceof Error ? err.message : "Retraining failed.");
    }
  };

  const copyCli = async () => {
    try {
      await navigator.clipboard.writeText(cliCommand);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Clipboard may be unavailable in non-HTTPS contexts
    }
  };

  const totalSelectedMb = selectedFiles.reduce(
    (sum, f) => sum + f.size / (1024 * 1024),
    0
  );

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={() => {
        if (!isBusy) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Dataset and CSV Integration Studio"
    >
      <div
        id="dataset-studio-modal"
        onClick={(e) => e.stopPropagation()}
        className="glass-card animate-modal-in flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border-sky-500/30 bg-[#070C1C]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-sky-500/15 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/15 text-sky-400">
              <Database className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Dataset &amp; Model Integration Studio
              </h2>
              <p className="text-xs text-slate-400">
                Plug in your own 70 MB+ CSV file(s) &amp; hot-reload LightGBM + SHAP + PSI live
              </p>
            </div>
          </div>

          <button
            type="button"
            id="close-dataset-modal-btn"
            disabled={isBusy}
            onClick={onClose}
            className="rounded-lg border border-slate-700/80 bg-slate-900/80 p-1.5 text-slate-400 transition-colors hover:border-sky-500/40 hover:text-slate-100 disabled:opacity-40"
            aria-label="Close Dataset Studio"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Active Model Summary Bar */}
          <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-sky-500/15 bg-slate-900/60 p-3 text-xs sm:grid-cols-4">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Active Source
              </div>
              <div className="font-mono-num mt-0.5 truncate font-semibold text-sky-300">
                {status?.active_source ?? "Loading..."}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Rows Trained
              </div>
              <div className="font-mono-num mt-0.5 font-semibold text-slate-100">
                {status?.total_rows ? status.total_rows.toLocaleString() : "—"}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                ROC-AUC / PR-AUC
              </div>
              <div className="font-mono-num mt-0.5 font-semibold text-emerald-400">
                {status?.metrics.roc_auc
                  ? `${status.metrics.roc_auc.toFixed(4)} / ${(status.metrics.pr_auc ?? 0).toFixed(3)}`
                  : "—"}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Schema
              </div>
              <div className="font-mono-num mt-0.5 text-[11px] text-slate-300">
                Time, V1..V28, Amt, Class
              </div>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-sky-500/15 bg-[#050816]/80 p-1">
            <button
              type="button"
              onClick={() => setActiveTab("upload")}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-all ${
                activeTab === "upload"
                  ? "bg-sky-500/20 text-sky-200 shadow-[inset_0_1px_0_rgba(56,189,248,0.3)]"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <UploadCloud className="h-3.5 w-3.5" />
              Direct Upload (70MB+ Ready)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("manual")}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-all ${
                activeTab === "manual"
                  ? "bg-sky-500/20 text-sky-200 shadow-[inset_0_1px_0_rgba(56,189,248,0.3)]"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              Manual Local Drop (/ml/data)
            </button>
          </div>

          {/* Tab 1: Streaming Browser Upload */}
          {activeTab === "upload" ? (
            <div className="space-y-3">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleFilesSelected(e.dataTransfer.files);
                }}
                onClick={() => !isBusy && fileInputRef.current?.click()}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-all ${
                  isDragging
                    ? "border-sky-400 bg-sky-500/15"
                    : "border-sky-500/25 bg-slate-900/40 hover:border-sky-400/50 hover:bg-sky-500/[0.06]"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  multiple
                  className="hidden"
                  onChange={(e) => handleFilesSelected(e.target.files)}
                />
                <UploadCloud className="h-8 w-8 text-sky-400" />
                <p className="mt-2 text-sm font-medium text-slate-100">
                  Drag &amp; drop your CSV file(s) here, or click to browse
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Streams in 2 MB chunks directly to <span className="font-mono-num text-sky-300">/ml/data/</span> — supports 70 MB–300 MB+ files &amp; multiple CSVs.
                </p>
              </div>

              {selectedFiles.length > 0 ? (
                <div className="space-y-2 rounded-xl border border-sky-500/20 bg-slate-900/70 p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">
                      Selected ({selectedFiles.length} file{selectedFiles.length > 1 ? "s" : ""})
                    </span>
                    <span className="font-mono-num text-sky-300">
                      {totalSelectedMb.toFixed(2)} MB total
                    </span>
                  </div>
                  <div className="space-y-1">
                    {selectedFiles.map((f) => (
                      <div
                        key={f.name}
                        className="flex items-center justify-between rounded-md bg-slate-950/70 px-2.5 py-1.5 text-xs"
                      >
                        <span className="flex items-center gap-2 font-mono-num text-slate-200">
                          <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
                          {f.name}
                        </span>
                        <span className="font-mono-num text-slate-400">
                          {(f.size / (1024 * 1024)).toFixed(2)} MB
                        </span>
                      </div>
                    ))}
                  </div>
                  <label className="flex items-center gap-2 pt-1 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={replaceExisting}
                      onChange={(e) => setReplaceExisting(e.target.checked)}
                      className="rounded border-slate-600 bg-slate-900 text-sky-400"
                    />
                    Replace existing CSVs in <span className="font-mono-num">/ml/data/</span>
                  </label>
                </div>
              ) : null}

              <button
                type="button"
                id="upload-retrain-btn"
                disabled={selectedFiles.length === 0 || isBusy}
                onClick={handleUploadAndTrain}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-400/50 bg-gradient-to-r from-sky-600 to-sky-500 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_24px_-6px_rgba(56,189,248,0.65)] transition-all hover:from-sky-500 hover:to-sky-400 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      {phase === "uploading"
                        ? `Streaming CSV... ${uploadPct}%`
                        : "Training LightGBM, SHAP & PSI Baseline..."}
                    </span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="h-4 w-4" />
                    <span>Upload, Train &amp; Hot-Reload Engine</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            /* Tab 2: Manual Local Drop Guide + Scan & Retrain */
            <div className="space-y-3.5 text-xs">
              <div className="rounded-xl border border-sky-500/20 bg-slate-900/60 p-3.5 space-y-2.5">
                <div className="font-semibold text-slate-100">
                  Step 1 — Copy your 70 MB CSV into <span className="font-mono-num text-sky-300">data/creditcard.csv</span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  Drop <span className="font-mono-num text-slate-200">creditcard.csv</span> (or any <span className="font-mono-num text-slate-200">*.csv</span> files with <span className="font-mono-num">Time, V1..V28, Amount, Class</span>) into:
                </p>
                <div className="rounded-lg border border-slate-800 bg-[#050816] px-3 py-2 font-mono-num text-[11px] text-sky-300">
                  {status?.data_dir ?? "/home/antigravity/data"}
                </div>

                <div className="pt-1 font-semibold text-slate-100">
                  Or run our one-command local helper (supports optional <span className="font-mono-num text-sky-300">FX_RATE=90</span> for EUR→INR):
                </div>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#050816] px-3 py-2">
                  <code className="flex items-center gap-2 font-mono-num text-[11px] text-emerald-300 overflow-x-auto">
                    <Terminal className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    {cliCommand}
                  </code>
                  <button
                    type="button"
                    onClick={copyCli}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-medium text-slate-300 hover:border-sky-400/40 hover:text-sky-200"
                  >
                    {copiedCmd ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    {copiedCmd ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>

              {/* Detected CSVs in data/ */}
              <div className="rounded-xl border border-sky-500/15 bg-slate-900/50 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-slate-200">
                    Detected Files in data/
                  </span>
                  <button
                    type="button"
                    onClick={refreshStatus}
                    className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Refresh
                  </button>
                </div>
                {status && status.csv_files.length > 0 ? (
                  <div className="space-y-1.5">
                    {status.csv_files.map((f) => (
                      <div
                        key={f.name}
                        className="flex items-center justify-between rounded-md bg-slate-950/70 px-2.5 py-1.5"
                      >
                        <span className="flex items-center gap-2 font-mono-num text-slate-200">
                          <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
                          {f.name}
                        </span>
                        <span className="font-mono-num text-slate-400">
                          {f.size_mb.toFixed(2)} MB
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    No CSV files detected in data/ yet (currently using 20k INR synthetic baseline).
                  </p>
                )}
              </div>

              <button
                type="button"
                id="rescan-retrain-btn"
                disabled={isBusy}
                onClick={handleRescanAndRetrain}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-600/90 px-4 py-2.5 text-xs font-semibold text-white transition-all hover:bg-emerald-500 disabled:opacity-50"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Scanning data/ &amp; Running 5-Fold LightGBM CV...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" />
                    <span>Scan data/ &amp; Retrain Live (INR)</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Upload / Training Progress Bar */}
          {isBusy ? (
            <div className="space-y-1.5 rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-sky-200">
                  {phase === "uploading"
                    ? "Streaming CSV chunks to FastAPI..."
                    : "Running chronological 75/25 split, LightGBM & SHAP TreeExplainer..."}
                </span>
                <span className="font-mono-num text-sky-300">
                  {phase === "uploading" ? `${uploadPct}%` : "Training"}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-400 transition-all duration-300 ${
                    phase === "training" ? "animate-pulse" : ""
                  }`}
                  style={{ width: phase === "training" ? "100%" : `${uploadPct}%` }}
                />
              </div>
            </div>
          ) : null}

          {/* Success Banner */}
          {phase === "done" && lastSummary ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div className="space-y-1">
                <div className="font-semibold">
                  Model hot-reloaded on {lastSummary.dataset_source}!
                </div>
                <div className="font-mono-num text-[11px] text-emerald-200/85">
                  {lastSummary.total_rows.toLocaleString()} rows · ROC-AUC{" "}
                  {(lastSummary.metrics.roc_auc ?? 0).toFixed(4)} · PR-AUC{" "}
                  {(lastSummary.metrics.pr_auc ?? 0).toFixed(4)} · Trained in{" "}
                  {lastSummary.training_duration_sec.toFixed(1)}s
                </div>
              </div>
            </div>
          ) : null}

          {/* Error Banner */}
          {errorMsg ? (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {errorMsg}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

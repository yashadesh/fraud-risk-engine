import type {
  DatasetStatusResponse,
  HealthResponse,
  RecalculateResponse,
  RetrainResponse,
  ScoredTransaction,
  StreamSpeed,
} from "@/types/fraud";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE_URL}/api/health`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Health check failed (${res.status})`);
  }
  return res.json();
}

export async function fetchDatasetStatus(): Promise<DatasetStatusResponse> {
  const res = await fetch(`${API_BASE_URL}/api/dataset/status`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Dataset status failed (${res.status})`);
  }
  return res.json();
}

export async function retrainFromDataDir(): Promise<RetrainResponse> {
  const res = await fetch(`${API_BASE_URL}/api/dataset/retrain`, {
    method: "POST",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: `Retrain failed (${res.status})` }));
    throw new Error(err.detail || `Retrain failed (${res.status})`);
  }
  return res.json();
}

export function uploadCsvFilesWithProgress(
  files: File[],
  replaceExisting: boolean,
  onProgress: (percent: number, phase: "uploading" | "training") => void
): Promise<RetrainResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    for (const file of files) {
      formData.append("files", file);
    }
    formData.append("replace_existing", String(replaceExisting));

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct, pct >= 100 ? "training" : "uploading");
      }
    };

    xhr.upload.onload = () => {
      onProgress(100, "training");
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText));
        } catch {
          reject(new Error("Invalid response from server."));
        }
      } else {
        try {
          const parsed = JSON.parse(xhr.responseText);
          reject(new Error(parsed.detail || `Upload failed (${xhr.status})`));
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      }
    };

    xhr.onerror = () => reject(new Error("Network error while uploading CSV."));
    xhr.open("POST", `${API_BASE_URL}/api/dataset/upload`);
    xhr.send(formData);
  });
}

export async function recalculateThresholds(
  t_2fa: number,
  t_block: number
): Promise<RecalculateResponse> {
  const res = await fetch(`${API_BASE_URL}/api/recalculate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ t_2fa, t_block }),
  });
  if (!res.ok) {
    throw new Error(`Recalculate failed (${res.status})`);
  }
  return res.json();
}

export async function injectFraudAttack(
  t_2fa: number,
  t_block: number
): Promise<ScoredTransaction> {
  const res = await fetch(`${API_BASE_URL}/api/inject-fraud`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ t_2fa, t_block }),
  });
  if (!res.ok) {
    throw new Error(`Inject fraud failed (${res.status})`);
  }
  return res.json();
}

export async function scoreTransaction(payload: {
  transaction_id?: string;
  features: Record<string, number>;
  t_2fa: number;
  t_block: number;
  record_telemetry?: boolean;
}): Promise<ScoredTransaction> {
  const body = {
    transaction_id: payload.transaction_id,
    ...payload.features,
    t_2fa: payload.t_2fa,
    t_block: payload.t_block,
    record_telemetry: payload.record_telemetry ?? false,
  };
  const res = await fetch(`${API_BASE_URL}/api/score`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Score failed (${res.status})`);
  }
  return res.json();
}

export function getStreamUrl(
  speed: StreamSpeed,
  t_2fa: number,
  t_block: number,
  modelVersion = 1
): string {
  const params = new URLSearchParams({
    speed: String(speed),
    t_2fa: t_2fa.toFixed(2),
    t_block: t_block.toFixed(2),
    v: String(modelVersion),
  });
  return `${API_BASE_URL}/api/stream?${params.toString()}`;
}

export function formatCurrency(value: number, showSign = false): string {
  const abs = Math.abs(value);
  const formatted = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);

  if (value < 0) return `-${formatted}`;
  if (showSign && value > 0) return `+${formatted}`;
  return formatted;
}

export function formatCompactInr(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 10_000_000) return `${sign}₹${(abs / 10_000_000).toFixed(1)}Cr`;
  if (abs >= 100_000) return `${sign}₹${(abs / 100_000).toFixed(1)}L`;
  if (abs >= 1_000) return `${sign}₹${(abs / 1_000).toFixed(0)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

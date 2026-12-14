#!/usr/bin/env bash
set -euo pipefail

# SentinelPay Helper — Load local CSV file(s) into data/creditcard.csv,
# run 5-fold CV LightGBM + SHAP + Parquet training in INR (₹), and hot-reload FastAPI.
#
# Usage:
#   ./scripts/load_my_csv.sh /path/to/creditcard.csv
#   FX_RATE=90 ./scripts/load_my_csv.sh /path/to/eur_creditcard.csv

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="${ROOT_DIR}/data"
PYTHON_BIN="${ROOT_DIR}/backend/.venv/bin/python"
FX_RATE="${FX_RATE:-1.0}"

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <path-to-csv-1> [path-to-csv-2 ...]"
  echo "Optional: FX_RATE=90 $0 ~/Downloads/creditcard.csv   # converts EUR amounts -> INR (₹)"
  exit 1
fi

mkdir -p "${DATA_DIR}"

if [[ $# -eq 1 ]]; then
  src="$1"
  if [[ ! -f "${src}" ]]; then
    echo "[ERROR] File not found: ${src}" >&2
    exit 1
  fi
  echo "[SentinelPay] Copying ${src} -> ${DATA_DIR}/creditcard.csv"
  cp -f "${src}" "${DATA_DIR}/creditcard.csv"
else
  for src in "$@"; do
    if [[ ! -f "${src}" ]]; then
      echo "[ERROR] File not found: ${src}" >&2
      exit 1
    fi
    base="$(basename "${src}")"
    echo "[SentinelPay] Copying ${src} -> ${DATA_DIR}/${base}"
    cp -f "${src}" "${DATA_DIR}/${base}"
  done
fi

echo "[SentinelPay] Running 5-fold CV training (INR, fx_rate=${FX_RATE})..."
"${PYTHON_BIN}" "${ROOT_DIR}/backend/ml/train.py" --fx-rate "${FX_RATE}"

if curl -sf http://localhost:8000/api/health >/dev/null 2>&1; then
  echo "[SentinelPay] Hot-reloading live FastAPI engine on port 8000..."
  curl -sf -X POST http://localhost:8000/api/dataset/reload | head -c 400
  echo ""
  echo "[SentinelPay] Done! Dashboard is now running on your INR dataset."
else
  echo "[SentinelPay] Training complete! Start the backend with:"
  echo "  backend/.venv/bin/uvicorn backend.main:app --host 0.0.0.0 --port 8000"
fi

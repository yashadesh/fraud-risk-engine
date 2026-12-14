# SentinelPay — Real-Time Fraud Risk, Drift & Explainability Engine

**SentinelPay** (`fraud-risk-engine`) is an end-to-end, low-latency payment fraud decisioning platform combining **LightGBM**, **TreeSHAP**, **FastAPI**, and a dark-mode **Next.js 14** Fraud Operations Command Center. Designed for extreme class imbalance (`0.173%` fraud prevalence across `284,807` ULB credit card transactions), the engine delivers sub-20 ms risk scoring, dynamic 3-tier cost-sensitive decisioning, Indian Rupee (`₹` / INR) & USD (`$`) financial views, and per-transaction local SHAP explanations.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Offline["Offline Training & Artifact Pipeline (Zero-Leakage)"]
        CSV["data/creditcard.csv<br/>284,807 txns (0.173% fraud)"] --> FE["Domain Feature Eng.<br/>Hour_of_Day + Log_Amount"]
        FE --> SPLIT["80/20 Stratified Split<br/>(Before Any Scaling)"]
        SPLIT -->|20% Untouched Test| PARQ["test_sample.parquet<br/>(2,000 Stratified Rows)"]
        SPLIT -->|80% Train| CV["5-Fold StratifiedKFold<br/>Fold-Isolated RobustScaler<br/>LightGBM (spw=577, max_delta_step=1)"]
        CV --> ART["backend/artifacts/<br/>model.joblib · scaler.joblib<br/>explainer.joblib · feature_names.json"]
    end

    subgraph Runtime["FastAPI Inference Microservice (:8000)"]
        ART -->|Loaded Once at Startup| ENG["FraudScoringEngine<br/>(Singleton)"]
        PARQ -->|Stream / Attack Simulation| ENG
        ENG --> SCORE["POST /api/v1/score<br/>GET /api/v1/stream/next"]
        ENG --> HEALTH["GET /health"]
    end

    subgraph UI["Fraud Operations Command Center (:3000)"]
        CTRL["Control Panel<br/>1.5s Live Poll · Simulate Fraud<br/>2FA & Hard-Block Sliders"] -->|Thresholds + Inject Flag| SCORE
        SCORE -->|Decision + Top-3 SHAP + Latency| FEED["Live Transaction Feed<br/>Tx ID · Amount · Risk % · Truth"]
        FEED -->|Click Row| SHAP["SHAP Explainability Inspector<br/>Radial Gauge · Plain-English Rationale<br/>Top-3 SHAP Impact Bars"]
    end
```

---

## ML Engineering Design Rationale

### 1. Why PR-AUC Over Accuracy (and ROC-AUC)
In real-world card fraud datasets like ULB (`492` frauds out of `284,807` transactions = `0.1727%` positive class):
- **Accuracy is misleading**: A trivial model predicting `LEGIT` for every transaction achieves **99.83% accuracy** while catching **0% of fraud**.
- **ROC-AUC can appear overly optimistic**: Because True Negatives (`~284k`) dominate the denominator of the False Positive Rate ($\text{FPR} = \text{FP} / (\text{FP} + \text{TN})$), hundreds of false-positive card declines barely budge the ROC curve.
- **PR-AUC (`average_precision_score`)** directly measures the trade-off between **Precision** (how many blocked customers were actually fraudsters) and **Recall** (how much total fraud was caught) across all operating thresholds — directly mirroring real risk-ops economics.

### 2. Why Fold-Isolated `RobustScaler` + `scale_pos_weight` Over Naive SMOTE
- **Preventing Preprocessing Leakage**: Fitting a scaler on the entire dataset before splitting leaks test distribution statistics (medians and IQRs) into training. SentinelPay performs the **80/20 stratified split first**, then fits `RobustScaler` strictly inside each of the 5 `StratifiedKFold` training folds on `["Time", "Amount", "Hour_of_Day", "Log_Amount"]` while preserving PCA components `V1`–`V28` unscaled.
- **Why `RobustScaler` over `StandardScaler`**: Payment amounts are heavily right-skewed with extreme high-ticket outliers (₹50 micro-charges to ₹2,50,000+ cashouts). `RobustScaler` centers on the median and scales by the interquartile range (IQR), preventing rare high-value outliers from compressing normal spend ranges.
- **Why `scale_pos_weight=577` + `max_delta_step=1.0` over Naive SMOTE**:
  - Naive SMOTE applied before CV creates synthetic minority interpolations that bleed across folds, inflating validation metrics and distorting posterior probabilities.
  - Even within-fold SMOTE struggles in 30-dimensional PCA space, fabricating unrealistic out-of-manifold fraud vectors and slowing training on large datasets.
  - Cost-weighted gradient boosting (`scale_pos_weight=577`, matching the negative-to-positive ratio) paired with `max_delta_step=1.0` (which prevents Newton leaf-step overflow under extreme imbalance) trains directly on authentic fraud manifolds while preserving crisp ranking power.

---

## Verified Benchmark Metrics (ULB `creditcard.csv`, 284,807 Rows, INR)

Evaluated on the official Kaggle ULB dataset (`227,845` train / `56,962` held-out test, INR FX `×90`, median amount `₹1,980.00`):

| Evaluation Split | PR-AUC | ROC-AUC | Precision @ `0.30` | Recall @ `0.30` | F1 @ `0.30` | Precision @ `0.75` | Recall @ `0.75` | F1 @ `0.75` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **5-Fold OOF CV** | `0.8266` | `0.9733` | `0.7698` | `0.8401` | `0.8034` | `0.8417` | `0.8096` | `0.8254` |
| **Held-Out 20% Test** | **`0.8614`** | **`0.9847`** | `0.6935` | `0.8776` | `0.7748` | `0.7679` | `0.8776` | **`0.8190`** |

- **Online Inference + Local SHAP Latency**: `~11–17 ms` per transaction (CPU singleton LightGBM + `shap.TreeExplainer`).

---

## 3-Tier Cost-Sensitive Decisioning & SHAP Explainability

Rather than forcing a rigid binary `0.50` cutoff, SentinelPay maps calibrated fraud probabilities to three operational tiers controlled in real time from the Command Center:

| Tier | Policy Rule | Operational Action | Risk / Friction Trade-Off |
| :--- | :--- | :--- | :--- |
| **`APPROVE`** | $p < t_{\text{2fa}}$ (default `< 0.30`) | Frictionless authorization | `₹0` customer friction; minimal fraud exposure |
| **`FLAG_2FA`** | $t_{\text{2fa}} \le p < t_{\text{block}}$ (`0.30 – 0.75`) | Step-up OTP / 3DS / UPI challenge | Low friction (`₹180` est.) while intercepting borderline fraud |
| **`HARD_BLOCK`** | $p \ge t_{\text{block}}$ (default `≥ 0.75`) | Instant decline & fraud alert | Prevents full fraud loss; avoids false-positive churn (`₹1,350` est.) |

For every scored transaction, **`shap.TreeExplainer`** computes exact local log-odds feature attributions across all 32 features and surfaces the **Top 3 SHAP Drivers** (`INCREASES_RISK` vs `DECREASES_RISK`) alongside a plain-English **Decision Rationale** for Risk Operations analysts.

---

## Repository Layout

```text
fraud-risk-engine/
├── data/
│   └── creditcard.csv            # Official ULB Kaggle dataset (284,807 rows)
├── backend/
│   ├── Dockerfile                # Lightweight python:3.11-slim + libgomp1 image
│   ├── requirements.txt          # Pinned FastAPI, LightGBM, SHAP & PyArrow deps
│   ├── ml/
│   │   └── train.py              # 5-fold StratifiedKFold CV & artifact pipeline
│   ├── app/
│   │   ├── schemas.py            # TransactionInput, ShapReason, ScoringResponse
│   │   ├── engine.py             # Singleton FraudScoringEngine + TreeSHAP
│   │   └── main.py               # FastAPI service (/health, /api/v1/score, /api/v1/stream/next)
│   └── artifacts/                # model.joblib, scaler.joblib, explainer.joblib,
│                                 # feature_names.json, test_sample.parquet
├── frontend/
│   ├── Dockerfile                # Multi-stage Node 20 Alpine Next.js production build
│   └── src/                      # Next.js 14 App Router + TypeScript + Tailwind UI
├── docker-compose.yml            # Full-stack container orchestration (:8000 & :3000)
└── README.md
```

---

## Quickstart

### 1. Train the Model & Export Artifacts
Place `creditcard.csv` into `data/creditcard.csv` (a realistic 20,000-row INR fallback runs automatically if omitted):

```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt

# Train on native INR amounts (or pass --fx-rate 90 to convert EUR ULB amounts -> INR ₹):
backend/.venv/bin/python backend/ml/train.py --fx-rate 90
```

This generates `model.joblib`, `scaler.joblib`, `explainer.joblib`, `feature_names.json`, and `test_sample.parquet` inside `backend/artifacts/`.

### 2. Run Locally (Development / Bare Metal)

**Terminal 1 — FastAPI Inference Microservice (`http://localhost:8000`):**
```bash
cd backend
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```
- Health check: `GET http://localhost:8000/health`
- Interactive Swagger docs: `http://localhost:8000/docs`
- Single transaction score: `POST http://localhost:8000/api/v1/score`
- Stream simulation: `GET http://localhost:8000/api/v1/stream/next?inject_fraud=false&step_up_threshold=0.30&block_threshold=0.75`

**Terminal 2 — Next.js 14 Command Center (`http://localhost:3000`):**
```bash
cd frontend
npm install
npm run dev
```

### 3. Run with Docker Compose (Production Stack)

Ensure `backend/artifacts/` has been generated via `train.py` first, then launch both services together:

```bash
docker compose up --build
# (or legacy CLI: docker-compose up --build)
```

- **Command Center UI**: `http://localhost:3000`
- **FastAPI Microservice**: `http://localhost:8000` (`NEXT_PUBLIC_API_URL=http://localhost:8000` wired automatically)
- `frontend` waits for `backend`'s `/health` check to pass before starting.

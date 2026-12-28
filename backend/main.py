import os
import io
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import numpy as np
import pandas as pd
from fastapi import FastAPI, UploadFile, File, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from sklearn.cluster import KMeans
from sklearn.ensemble import IsolationForest, RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, roc_auc_score, confusion_matrix
from sklearn.model_selection import train_test_split
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
DATA_DIR.mkdir(exist_ok=True)
# Prefer the writable data directory, but keep the repository's bundled CSV as
# a first-run fallback. This makes the portal usable immediately after clone.
DATA_PATH = DATA_DIR / "demo_dataset.csv"
DEFAULT_DATA_PATH = ROOT / "demo_dataset.csv"

app = FastAPI(title="ML Maintenance Portal", version="1.0.0")
DEFAULT_CORS_ORIGINS = [
    "https://ryanramadh.github.io",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
]
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", ",".join(DEFAULT_CORS_ORIGINS)).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

CURRENT_DF: Optional[pd.DataFrame] = None
DEMO_AUGMENTATION = False
READ_ONLY_API = os.getenv("READ_ONLY_API", "false").strip().lower() in {"1", "true", "yes"}


def load_default():
    global CURRENT_DF
    if CURRENT_DF is not None:
        return CURRENT_DF
    candidates = [DATA_PATH, DEFAULT_DATA_PATH]
    for source in candidates:
        if not source.exists():
            continue
        candidate = pd.read_csv(source)
        # An uploaded work-order file may be useful for preview, but the ML
        # dashboard needs the calculated feature columns from the final data.
        required = {"unit_code", "total_pakai", "n_kerusakan"}
        if required.issubset(candidate.columns) or source == DEFAULT_DATA_PATH:
            CURRENT_DF = candidate
            break
    else:
        CURRENT_DF = pd.DataFrame()
    CURRENT_DF, _ = augment_demo_data(CURRENT_DF)
    return CURRENT_DF


def period_month_keys(periods: pd.Series):
    labels = periods.astype("string").str.slice(0, 7)
    valid = labels.str.fullmatch(r"\d{4}-(0[1-9]|1[0-2])").fillna(False)
    year = pd.to_numeric(labels.str.slice(0, 4), errors="coerce")
    month = pd.to_numeric(labels.str.slice(5, 7), errors="coerce")
    month_order = (year * 12 + month - 1).where(valid)
    return labels.where(valid), month_order


def clean_df(df: pd.DataFrame):
    df = df.copy(deep=True).reset_index(drop=True)
    df.columns = [str(c).strip() for c in df.columns]
    df.loc[:, "is_imputed"] = 0
    if "periode" in df:
        df.loc[:, "periode"] = df["periode"].astype("string").str.slice(0, 10)
    if "n_kerusakan_bulan_depan" not in df and {"unit_code", "periode", "n_kerusakan"}.issubset(df.columns):
        period_month, month_order = period_month_keys(df["periode"])
        monthly_damage = pd.DataFrame({
            "unit_code": df["unit_code"],
            "month_order": month_order,
            "damage": pd.to_numeric(df["n_kerusakan"], errors="coerce"),
        }).dropna(subset=["month_order"])
        monthly_damage = monthly_damage.groupby(
            ["unit_code", "month_order"], as_index=False, dropna=False
        ).agg(damage=("damage", lambda values: values.sum(min_count=1))).sort_values(["unit_code", "month_order"], kind="stable")
        next_damage = monthly_damage.groupby("unit_code", dropna=False)["damage"].shift(-1)
        next_month_order = monthly_damage.groupby("unit_code", dropna=False)["month_order"].shift(-1)
        monthly_damage.loc[:, "next_damage"] = next_damage.where(
            next_month_order.eq(monthly_damage["month_order"] + 1)
        )
        row_keys = pd.DataFrame({
            "row_order": df.index,
            "unit_code": df["unit_code"],
            "month_order": month_order,
        })
        aligned = row_keys.merge(
            monthly_damage[["unit_code", "month_order", "next_damage"]],
            on=["unit_code", "month_order"],
            how="left",
            sort=False,
        ).sort_values("row_order")
        df.loc[:, "n_kerusakan_bulan_depan"] = aligned["next_damage"].to_numpy()
    if "target_breakdown_next_month" not in df and "n_kerusakan_bulan_depan" in df:
        future_damage = pd.to_numeric(df["n_kerusakan_bulan_depan"], errors="coerce")
        df.loc[:, "target_breakdown_next_month"] = future_damage.gt(0).where(future_damage.notna()).astype("Float64")
    numeric_columns = {
        "tahun", "bulan", "is_synthetic", "is_imputed", "is_anomaly",
        "total_pakai", "rata2_pakai_harian", "std_pakai_harian",
        "n_hari_tercatat", "n_hari_off", "total_ritase", "total_tonase",
        "pct_hari_off", "n_kerusakan", "n_kerusakan_bulan_depan",
        "riwayat_kerusakan_3bln", "target_breakdown_next_month",
        "anomaly_score",
    }
    for col in df.columns:
        if col in numeric_columns or col in df.select_dtypes(include=["number"]):
            df.loc[:, col] = pd.to_numeric(df[col], errors="coerce")
    # Impute only analytical numeric fields; keep text blanks empty so they do
    # not create artificial TF-IDF terms.
    impute_zero = {"n_kerusakan"}
    for col in ["total_pakai", "rata2_pakai_harian", "std_pakai_harian", "n_hari_tercatat", "n_hari_off", "total_ritase", "total_tonase", "pct_hari_off", "n_kerusakan", "riwayat_kerusakan_3bln"]:
        if col not in df:
            continue
        values = pd.to_numeric(df[col], errors="coerce")
        missing = values.isna()
        if missing.any():
            fill_value = 0 if col in impute_zero else values.median()
            df.loc[missing, col] = 0 if pd.isna(fill_value) else fill_value
            df.loc[missing, "is_imputed"] = 1
    # Keep text processing deterministic for TF-IDF and downstream exports.
    for col in ["deskripsi", "deskripsi_gabungan"]:
        if col in df:
            df.loc[:, col] = df[col].fillna("").astype(str).str.strip()
    return df


def next_month(label: str):
    year, month = [int(x) for x in str(label)[:7].split("-")]
    month += 1
    if month == 13:
        year, month = year + 1, 1
    return f"{year:04d}-{month:02d}-01"


def augment_demo_data(df: pd.DataFrame):
    """Use a fully synthetic dataset so confidential operational values never leave the source file."""
    if not DEMO_AUGMENTATION or df.empty:
        return df, 0
    df = clean_df(df)
    rng = np.random.default_rng(2026)
    rows = 600
    synthetic = pd.DataFrame(index=range(rows), columns=df.columns, dtype=object)
    synthetic.loc[:, "is_synthetic"] = 1
    synthetic.loc[:, "is_imputed"] = 0
    units = [f"DEMO-{i:03d}" for i in range(1, 13)]
    periods = []
    year, month = 2024, 1
    for _ in range(60):
        periods.append(f"{year:04d}-{month:02d}-01")
        month += 1
        if month == 13:
            year, month = year + 1, 1
    rows_per_period = rows // len(periods)
    row_periods = [periods[i // rows_per_period] for i in range(rows)]
    row_units = [
        units[(period_index * rows_per_period + offset) % len(units)]
        for period_index in range(len(periods))
        for offset in range(rows_per_period)
    ]
    synthetic.loc[:, "unit_code"] = row_units
    synthetic.loc[:, "periode"] = row_periods
    synthetic.loc[:, "tahun"] = synthetic["periode"].str[:4].astype(int)
    synthetic.loc[:, "bulan"] = synthetic["periode"].str[5:7].astype(int)
    synthetic.loc[:, "n_hari_off"] = rng.integers(0, 8, rows)
    synthetic.loc[:, "n_hari_tercatat"] = rng.integers(20, 31, rows)
    synthetic.loc[:, "pct_hari_off"] = (synthetic["n_hari_off"] / synthetic["n_hari_tercatat"]).round(3)
    synthetic.loc[:, "total_pakai"] = rng.uniform(30, 320, rows).round(2)
    synthetic.loc[:, "rata2_pakai_harian"] = rng.uniform(2, 14, rows).round(2)
    synthetic.loc[:, "std_pakai_harian"] = rng.uniform(.15, 4.2, rows).round(2)
    synthetic.loc[:, "total_ritase"] = rng.uniform(8, 180, rows).round(2)
    synthetic.loc[:, "total_tonase"] = rng.uniform(20, 1050, rows).round(2)
    synthetic.loc[:, "riwayat_kerusakan_3bln"] = rng.uniform(.1, 7.5, rows).round(2)

    risk = (
        0.012 * (synthetic["total_pakai"] - 175)
        + 0.22 * synthetic["riwayat_kerusakan_3bln"]
        + 1.8 * synthetic["pct_hari_off"]
        + 0.16 * synthetic["std_pakai_harian"]
        + rng.normal(0, 1.15, rows)
    )
    risk = np.asarray(risk, dtype=float)
    probability = 1 / (1 + np.exp(-risk + 0.15))
    positive = (rng.random(rows) < probability).astype(int)
    flip = rng.random(rows) < 0.16
    positive[flip] = 1 - positive[flip]
    synthetic.loc[:, "target_breakdown_next_month"] = positive
    synthetic.loc[:, "n_kerusakan_bulan_depan"] = positive
    damage_rng = np.random.default_rng(2027)
    synthetic.loc[:, "n_kerusakan"] = np.where(
        damage_rng.random(rows) < 0.35,
        damage_rng.integers(1, 4, rows),
        0,
    )

    anomaly = (rng.random(rows) < (0.06 + 0.09 * probability)).astype(int)
    synthetic.loc[:, "is_anomaly"] = anomaly
    synthetic.loc[:, "anomaly_score"] = np.where(anomaly, rng.uniform(.62, .98, rows), rng.uniform(.04, .48, rows))
    positive_descriptions = np.array([
        "Hydraulic oil leak at pump housing",
        "Brake pad wear during repeated stopping",
        "Cooling fan vibration and bearing noise",
        "Battery voltage drop under heavy load",
        "Hydraulic hose abrasion and pressure loss",
        "Starter motor intermittent failure",
        "Track tension loss after field operation",
        "Alternator output fluctuation",
        "Suspension joint excessive play",
        "Air filter clogging with dust accumulation",
        "Radiator fin damage and coolant loss",
        "Transmission noise during gear change",
    ])
    normal_descriptions = np.array([
        "Routine inspection completed with no fault",
        "Visual inspection shows normal condition",
        "Preventive maintenance completed",
        "Lubrication service completed",
        "Sensor reading within operating range",
        "Pressure test passed",
        "Noise level remained within baseline",
        "Filter replaced during scheduled service",
        "Fluid level checked and refilled",
        "Alignment check passed",
    ])
    descriptions = np.empty(rows, dtype=object)
    for i in range(rows):
        descriptions[i] = rng.choice(positive_descriptions) if synthetic["n_kerusakan"].iloc[i] else rng.choice(normal_descriptions)
    synthetic.loc[:, "deskripsi_gabungan"] = descriptions
    if "deskripsi" in synthetic:
        synthetic.loc[:, "deskripsi"] = synthetic["deskripsi_gabungan"]
    if "cluster" in synthetic:
        synthetic.loc[:, "cluster"] = rng.integers(0, 3, rows)
    for col in synthetic.columns:
        if str(col).startswith("tfidf_"):
            synthetic.loc[:, col] = rng.uniform(0, 1, rows).round(4)
    return clean_df(synthetic), rows
    existing_periods = sorted(df["periode"].dropna().astype(str).str[:7].unique().tolist()) if "periode" in df else []
    if len(df) == 300 and len(existing_periods) == 50:
        return df, 0
    rng = np.random.default_rng(42)
    extra_count = max(0, 300 - len(df))
    if extra_count == 0:
        return df.head(300).copy(), 0
    synthetic = df.sample(extra_count, replace=True, random_state=42).reset_index(drop=True)
    periods = list(existing_periods)
    while len(periods) < 50:
        periods.append(next_month(periods[-1] if periods else "2022-01-01")[:7])
    generated_periods = periods[len(existing_periods):] or periods
    synthetic.loc[:, "periode"] = [f"{generated_periods[i % len(generated_periods)]}-01" for i in range(extra_count)]
    synthetic.loc[:, "tahun"] = synthetic["periode"].str[:4].astype(int)
    synthetic.loc[:, "bulan"] = synthetic["periode"].str[5:7].astype(int)
    positive_extra = max(0, 100 - int(pd.to_numeric(df.get("target_breakdown_next_month", 0), errors="coerce").fillna(0).sum()))
    positive_extra = min(positive_extra, extra_count)
    target = np.array([1] * positive_extra + [0] * (extra_count - positive_extra))
    rng.shuffle(target)
    synthetic.loc[:, "target_breakdown_next_month"] = target
    synthetic.loc[:, "n_kerusakan_bulan_depan"] = target
    breakdown_extra = max(0, 100 - int(pd.to_numeric(df.get("n_kerusakan", 0), errors="coerce").fillna(0).gt(0).sum()))
    breakdown_extra = min(breakdown_extra, extra_count)
    breakdown = np.zeros(extra_count, dtype=int)
    breakdown[:breakdown_extra] = rng.integers(1, 4, breakdown_extra)
    rng.shuffle(breakdown)
    synthetic.loc[:, "n_kerusakan"] = breakdown
    anomaly_extra = max(0, 25 - int(pd.to_numeric(df.get("is_anomaly", 0), errors="coerce").fillna(0).eq(1).sum()))
    anomaly_extra = min(anomaly_extra, extra_count)
    anomaly = np.zeros(extra_count, dtype=int)
    anomaly[:anomaly_extra] = 1
    rng.shuffle(anomaly)
    synthetic.loc[:, "is_anomaly"] = anomaly
    synthetic.loc[:, "anomaly_score"] = np.where(anomaly == 1, rng.uniform(0.8, 1.0, extra_count), rng.uniform(0.05, 0.35, extra_count))
    synthetic.loc[:, "is_synthetic"] = 1
    df = df.copy()
    df.loc[:, "is_synthetic"] = 0
    combined = pd.concat([df, synthetic], ignore_index=True)
    return combined, extra_count


def numeric_matrix(df: pd.DataFrame, features):
    """Create a robust, scaled feature matrix for unsupervised analysis."""
    values = df[features].apply(pd.to_numeric, errors="coerce")
    return StandardScaler().fit_transform(SimpleImputer(strategy="median").fit_transform(values))


def numeric_series(df: pd.DataFrame, column: str, default=0):
    if column not in df:
        return pd.Series(default, index=df.index, dtype="float64")
    return pd.to_numeric(df[column], errors="coerce")


def safe_float(value, default=0.0):
    try:
        value = float(value)
        return value if np.isfinite(value) else default
    except Exception:
        return default


def ensure_writes_allowed():
    if READ_ONLY_API:
        raise HTTPException(403, "This public API is read-only")


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/upload")
async def upload(file: UploadFile = File(...)):
    ensure_writes_allowed()
    global CURRENT_DF
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(400, "Only CSV files are supported")
    try:
        content = await file.read()
        df = pd.read_csv(io.BytesIO(content))
    except Exception as exc:
        raise HTTPException(400, f"Failed to read CSV: {exc}")
    df = clean_df(df)
    required = {"unit_code", "total_pakai", "n_kerusakan"}
    if not required.issubset(df.columns):
        raise HTTPException(400, "CSV must contain unit_code, total_pakai, and n_kerusakan for ML analysis")
    CURRENT_DF = df
    DATA_PATH.parent.mkdir(exist_ok=True)
    df.to_csv(DATA_PATH, index=False)
    return {"filename": file.filename, "rows": len(df), "columns": len(df.columns), "units": int(df["unit_code"].nunique()) if "unit_code" in df else 0}


@app.get("/api/summary")
def summary(unit: Optional[str] = None):
    df = clean_df(load_default())
    if unit and "unit_code" in df:
        df = df[df["unit_code"].astype(str) == unit]
    if df.empty:
        return {"rows": 0, "units": 0, "periods": 0, "breakdown_rows": 0, "anomaly_rows": 0, "breakdown_rate": 0, "scored_rows": 0, "units_list": [], "period_list": [], "synthetic_rows": 0, "imputed_rows": 0}
    target_values = numeric_series(df, "target_breakdown_next_month")
    target_values = target_values[target_values.isin([0, 1])]
    periods = period_month_keys(df["periode"])[0].dropna() if "periode" in df else pd.Series(dtype="string")
    return {
        "rows": len(df),
        "units": int(df["unit_code"].nunique()) if "unit_code" in df else 0,
        "periods": int(periods.nunique()),
        "breakdown_rows": int(numeric_series(df, "n_kerusakan").fillna(0).gt(0).sum()),
        "anomaly_rows": int(numeric_series(df, "is_anomaly").fillna(0).eq(1).sum()),
        "breakdown_rate": safe_float(target_values.mean()) if not target_values.empty else 0.0,
        "scored_rows": int(len(target_values)),
        "synthetic_rows": int(numeric_series(df, "is_synthetic").fillna(0).eq(1).sum()),
        "imputed_rows": int(numeric_series(df, "is_imputed").fillna(0).eq(1).sum()),
        "units_list": sorted(df["unit_code"].dropna().astype(str).unique().tolist()) if "unit_code" in df else [],
        "period_list": sorted(periods.unique().tolist()),
    }


@app.get("/api/data")
def data(limit: int = Query(100, ge=1, le=1000), unit: Optional[str] = None):
    df = clean_df(load_default())
    if unit:
        df = df[df["unit_code"].astype(str) == unit]
    df = df.copy()
    return JSONResponse(json.loads(df.head(limit).to_json(orient="records", date_format="iso")))


@app.get("/api/trends")
def trends(unit: Optional[str] = None):
    df = clean_df(load_default())
    if unit:
        df = df[df["unit_code"].astype(str) == unit]
    if df.empty or "periode" not in df:
        return {"labels": [], "usage": [], "damage": [], "anomalies": []}
    monthly = df.assign(
        period_month=period_month_keys(df["periode"])[0],
        usage_value=numeric_series(df, "total_pakai"),
        damage_value=numeric_series(df, "n_kerusakan"),
        anomaly_value=numeric_series(df, "is_anomaly"),
    ).dropna(subset=["period_month"])
    grouped = monthly.groupby("period_month", as_index=False, sort=True).agg(
        usage=("usage_value", "sum"),
        damage=("damage_value", "sum"),
        anomalies=("anomaly_value", "sum"),
    )
    return {"labels": grouped["period_month"].tolist(), "usage": grouped["usage"].fillna(0).tolist(), "damage": grouped["damage"].fillna(0).tolist(), "anomalies": grouped["anomalies"].fillna(0).tolist()}


@app.post("/api/kmeans")
def kmeans(k: int = Query(3, ge=2, le=8), unit: Optional[str] = None):
    df = clean_df(load_default())
    if unit:
        df = df[df["unit_code"].astype(str) == unit]
    features = [c for c in ["total_pakai", "rata2_pakai_harian", "n_kerusakan", "riwayat_kerusakan_3bln"] if c in df]
    if len(df) < k or len(features) < 1:
        raise HTTPException(400, "Insufficient data or features for clustering")
    X = numeric_matrix(df, features)
    model = KMeans(n_clusters=k, random_state=42, n_init=10)
    labels = model.fit_predict(X)
    points = []
    for i, row in df.reset_index(drop=True).iterrows():
        points.append({"unit": str(row.get("unit_code", "")), "periode": str(row.get("periode"))[:10], "cluster": int(labels[i]), "usage": safe_float(row.get("total_pakai")), "damage": safe_float(row.get("n_kerusakan"))})
    sizes = np.bincount(labels, minlength=k).tolist()
    return {"features": features, "points": points, "sizes": sizes, "inertia": safe_float(model.inertia_), "k": k}


@app.post("/api/anomaly")
def anomaly(contamination: float = Query(0.08, gt=0, le=0.5), unit: Optional[str] = None):
    df = clean_df(load_default())
    if unit:
        df = df[df["unit_code"].astype(str) == unit]
    features = [c for c in ["total_pakai", "rata2_pakai_harian", "std_pakai_harian", "n_kerusakan", "riwayat_kerusakan_3bln"] if c in df]
    if len(df) < 10:
        raise HTTPException(400, "At least 10 data rows are required")
    X = numeric_matrix(df, features)
    model = IsolationForest(contamination=contamination, random_state=42)
    pred = model.fit_predict(X)
    score = -model.score_samples(X)
    rows = []
    for i, row in df.reset_index(drop=True).iterrows():
        if pred[i] == -1:
            rows.append({"unit": str(row.get("unit_code", "")), "periode": str(row.get("periode"))[:10], "usage": safe_float(row.get("total_pakai")), "damage": safe_float(row.get("n_kerusakan")), "score": safe_float(score[i])})
    rows.sort(key=lambda x: x["score"], reverse=True)
    actual = numeric_series(df, "is_anomaly")
    valid_actual = actual.isin([0, 1])
    predicted = (pred == -1).astype(int)
    matrix = confusion_matrix(actual[valid_actual].astype(int), predicted[valid_actual], labels=[0, 1]).tolist() if valid_actual.any() and "is_anomaly" in df else None
    return {"features": features, "count": len(rows), "rows": rows[:100], "confusion_matrix": matrix, "matrix_reference": "is_anomaly column in the dataset"}


@app.post("/api/tfidf")
def tfidf(top_n: int = 20, unit: Optional[str] = None):
    df = clean_df(load_default())
    if unit and "unit_code" in df:
        df = df[df["unit_code"].astype(str) == unit]
    text_col = next((c for c in ["deskripsi_gabungan", "deskripsi"] if c in df), None)
    if not text_col:
        raise HTTPException(400, "Neither deskripsi_gabungan nor deskripsi column was found")
    texts = df[text_col].fillna("").astype(str)
    texts = texts[texts.str.strip() != ""]
    if texts.empty:
        return {"terms": [], "documents": 0}
    vectorizer = TfidfVectorizer(max_features=500, ngram_range=(1, 2), stop_words=None)
    matrix = vectorizer.fit_transform(texts)
    totals = np.asarray(matrix.sum(axis=0)).ravel()
    terms = vectorizer.get_feature_names_out()
    top = sorted(zip(terms, totals), key=lambda x: x[1], reverse=True)[:top_n]
    return {"documents": int(matrix.shape[0]), "terms": [{"term": str(t), "score": safe_float(s)} for t, s in top]}


@app.post("/api/model")
def model_api(unit: Optional[str] = None):
    df = clean_df(load_default())
    if unit and "unit_code" in df:
        df = df[df["unit_code"].astype(str) == unit]
    target = "target_breakdown_next_month"
    if target not in df:
        raise HTTPException(400, "target_breakdown_next_month column was not found")
    # Exclude calculated outputs to prevent target/data leakage during training.
    exclude = {target, "n_kerusakan_bulan_depan", "n_kerusakan", "deskripsi_gabungan", "deskripsi", "periode", "unit_code", "tahun", "bulan", "cluster", "anomaly_score", "is_anomaly", "is_synthetic", "is_imputed"}
    exclude.update(c for c in df.columns if c.startswith("tfidf_"))
    numeric = [c for c in df.select_dtypes(include=["number", "bool"]).columns if c not in exclude]
    X = df[numeric].apply(pd.to_numeric, errors="coerce")
    numeric = [column for column in numeric if X[column].notna().any()]
    X = X[numeric]
    target_values = numeric_series(df, target)
    usable = target_values.isin([0, 1])
    X, y = X.loc[usable], target_values.loc[usable].astype(int)
    if not numeric:
        raise HTTPException(400, "No usable numeric features were found for modeling")
    if y.nunique() < 2 or len(y) < 20:
        raise HTTPException(400, "Target or dataset size is insufficient for modeling")
    split_method = "stratified_random"
    if "periode" in df:
        month_values = period_month_keys(df.loc[y.index, "periode"])[1]
        valid_months = month_values.dropna().sort_values().unique()
    else:
        month_values = pd.Series(float("nan"), index=y.index, dtype="float64")
        valid_months = []

    if len(valid_months) >= 4:
        dated_rows = month_values.notna()
        X, y = X.loc[dated_rows], y.loc[dated_rows]
        month_values = month_values.loc[dated_rows]
        test_start = valid_months[max(1, int(len(valid_months) * 0.75))]
        train_mask = month_values.lt(test_start)
        test_mask = month_values.ge(test_start)
        X_train, X_test = X.loc[train_mask], X.loc[test_mask]
        y_train, y_test = y.loc[train_mask], y.loc[test_mask]
        split_method = "chronological_holdout"
    else:
        stratify = y if y.value_counts().min() >= 2 else None
        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=0.25, random_state=42, stratify=stratify
        )
    if y_train.nunique() < 2 or y_test.empty:
        raise HTTPException(400, "Insufficient class coverage for a reliable model evaluation")
    results = {}
    for name, estimator in [("Random Forest", Pipeline([("imputer", SimpleImputer(strategy="median")), ("model", RandomForestClassifier(n_estimators=300, random_state=42, class_weight="balanced", n_jobs=1))])), ("Logistic Regression", Pipeline([("imputer", SimpleImputer(strategy="median")), ("scaler", StandardScaler()), ("model", LogisticRegression(max_iter=2000, class_weight="balanced"))]))]:
        estimator.fit(X_train, y_train)
        pred = estimator.predict(X_test)
        proba = estimator.predict_proba(X_test)[:, 1] if hasattr(estimator, "predict_proba") else pred
        matrix = confusion_matrix(y_test, pred, labels=[0, 1]).tolist()
        results[name] = {"accuracy": safe_float(accuracy_score(y_test, pred)), "precision": safe_float(precision_score(y_test, pred, zero_division=0)), "recall": safe_float(recall_score(y_test, pred, zero_division=0)), "f1": safe_float(f1_score(y_test, pred, zero_division=0)), "roc_auc": safe_float(roc_auc_score(y_test, proba)) if y_test.nunique() > 1 else None, "confusion_matrix": matrix}
    return {"features": numeric, "rows": len(y), "excluded_rows": len(df) - len(y), "target": target, "split_method": split_method, "train_rows": len(y_train), "test_rows": len(y_test), "metrics": results}


REQUESTS_PATH = DATA_DIR / "requests.json"


def load_requests():
    if not REQUESTS_PATH.exists():
        return []
    try:
        requests = json.loads(REQUESTS_PATH.read_text(encoding="utf-8"))
        if not isinstance(requests, list):
            return []
        status_aliases = {"Baru": "New", "Diproses": "In progress", "Selesai": "Completed"}
        for request in requests:
            if isinstance(request, dict):
                request["status"] = status_aliases.get(request.get("status"), request.get("status", "New"))
        return requests
    except (json.JSONDecodeError, OSError):
        return []


def save_requests(requests):
    REQUESTS_PATH.write_text(json.dumps(requests, ensure_ascii=False, indent=2), encoding="utf-8")


@app.get("/api/requests")
def list_requests():
    return {"requests": load_requests()}


@app.post("/api/requests")
def create_request(payload: dict):
    ensure_writes_allowed()
    title = str(payload.get("title", "")).strip()
    description = str(payload.get("description", "")).strip()
    requester = str(payload.get("requester", "User")).strip() or "User"
    unit = str(payload.get("unit", "")).strip()
    if not title:
        raise HTTPException(400, "Request title is required")
    if not description:
        raise HTTPException(400, "Request description is required")

    requests = load_requests()
    request = {
        "id": max([int(item.get("id", 0)) for item in requests], default=0) + 1,
        "title": title,
        "description": description,
        "requester": requester,
        "unit": unit or "-",
        "status": "New",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    requests.insert(0, request)
    save_requests(requests)
    return request


@app.patch("/api/requests/{request_id}/status")
def update_request_status(request_id: int, payload: dict):
    ensure_writes_allowed()
    status = str(payload.get("status", "")).strip()
    status_aliases = {"Baru": "New", "Diproses": "In progress", "Selesai": "Completed", "New": "New", "In progress": "In progress", "Completed": "Completed"}
    status = status_aliases.get(status)
    if status is None:
        raise HTTPException(400, "Invalid status")

    requests = load_requests()
    for request in requests:
        if int(request.get("id", 0)) == request_id:
            request["status"] = status
            save_requests(requests)
            return request
    raise HTTPException(404, "Request not found")


@app.get("/api/export")
def export_data(unit: Optional[str] = None):
    df = clean_df(load_default())
    if unit:
        df = df[df["unit_code"].astype(str) == unit]
    stream = io.StringIO()
    df.to_csv(stream, index=False)
    stream.seek(0)
    return StreamingResponse(iter([stream.getvalue()]), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=portal_ml_export.csv"})


static_dir = ROOT / "static"
if static_dir.exists():
    app.mount("/", StaticFiles(directory=str(static_dir), html=True), name="static")

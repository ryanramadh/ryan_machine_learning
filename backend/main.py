import os
import io
import json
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
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, roc_auc_score
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parents[1]
DATA_PATH = ROOT / "data" / "dataset_final_lengkap.csv"
DATA_PATH.parent.mkdir(exist_ok=True)

app = FastAPI(title="ML Maintenance Portal", version="1.0.0")
app.add_middleware(CORS, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

CURRENT_DF: Optional[pd.DataFrame] = None


def load_default():
    global CURRENT_DF
    if CURRENT_DF is not None:
        return CURRENT_DF
    if DATA_PATH.exists():
        CURRENT_DF = pd.read_csv(DATA_PATH)
    else:
        CURRENT_DF = pd.DataFrame()
    return CURRENT_DF


def clean_df(df: pd.DataFrame):
    df = df.copy()
    df.columns = [str(c).strip() for c in df.columns]
    if "periode" in df:
        df["periode"] = pd.to_datetime(df["periode"], errors="coerce")
    if "n_kerusakan_bulan_depan" not in df and "n_kerusakan" in df:
        df["n_kerusakan_bulan_depan"] = df.groupby("unit_code")["n_kerusakan"].shift(-1)
    if "target_breakdown_next_month" not in df and "n_kerusakan_bulan_depan" in df:
        df["target_breakdown_next_month"] = (pd.to_numeric(df["n_kerusakan_bulan_depan"], errors="coerce").fillna(0) > 0).astype(int)
    for col in df.select_dtypes(include=["number"]):
        df[col] = pd.to_numeric(df[col], errors="coerce")
    return df


def safe_float(value, default=0.0):
    try:
        value = float(value)
        return value if np.isfinite(value) else default
    except Exception:
        return default


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/upload")
async def upload(file: UploadFile = File(...)):
    global CURRENT_DF
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(400, "Hanya file CSV yang didukung")
    try:
        content = await file.read()
        df = pd.read_csv(io.BytesIO(content))
    except Exception as exc:
        raise HTTPException(400, f"Gagal membaca CSV: {exc}")
    df = clean_df(df)
    CURRENT_DF = df
    DATA_PATH.parent.mkdir(exist_ok=True)
    df.to_csv(DATA_PATH, index=False)
    return {"filename": file.filename, "rows": len(df), "columns": len(df.columns), "units": int(df["unit_code"].nunique()) if "unit_code" in df else 0}


@app.get("/api/summary")
def summary():
    df = clean_df(load_default())
    if df.empty:
        return {"rows": 0, "units": 0, "periods": 0, "breakdown_rows": 0, "anomaly_rows": 0, "breakdown_rate": 0, "units_list": [], "period_list": []}
    return {
        "rows": len(df),
        "units": int(df["unit_code"].nunique()) if "unit_code" in df else 0,
        "periods": int(df["periode"].nunique()) if "periode" in df else 0,
        "breakdown_rows": int(pd.to_numeric(df.get("n_kerusakan", 0), errors="coerce").fillna(0).gt(0).sum()),
        "anomaly_rows": int(pd.to_numeric(df.get("is_anomaly", 0), errors="coerce").fillna(0).eq(1).sum()),
        "breakdown_rate": safe_float(pd.to_numeric(df.get("target_breakdown_next_month", 0), errors="coerce").fillna(0).mean()),
        "units_list": sorted(df["unit_code"].dropna().astype(str).unique().tolist()) if "unit_code" in df else [],
        "period_list": sorted(df["periode"].dropna().dt.strftime("%Y-%m").unique().tolist()) if "periode" in df else [],
    }


@app.get("/api/data")
def data(limit: int = Query(100, ge=1, le=1000), unit: Optional[str] = None):
    df = clean_df(load_default())
    if unit:
        df = df[df["unit_code"].astype(str) == unit]
    df = df.copy()
    if "periode" in df:
        df["periode"] = df["periode"].dt.strftime("%Y-%m-%d")
    return JSONResponse(json.loads(df.head(limit).to_json(orient="records", date_format="iso")))


@app.get("/api/trends")
def trends(unit: Optional[str] = None):
    df = clean_df(load_default())
    if unit:
        df = df[df["unit_code"].astype(str) == unit]
    if df.empty or "periode" not in df:
        return {"labels": [], "usage": [], "damage": [], "anomalies": []}
    grouped = df.groupby("periode", as_index=False).agg(
        usage=("total_pakai", "sum") if "total_pakai" in df else ("periode", "count"),
        damage=("n_kerusakan", "sum") if "n_kerusakan" in df else ("periode", "count"),
        anomalies=("is_anomaly", "sum") if "is_anomaly" in df else ("periode", "count"),
    ).sort_values("periode")
    return {"labels": grouped["periode"].dt.strftime("%Y-%m").tolist(), "usage": grouped["usage"].fillna(0).tolist(), "damage": grouped["damage"].fillna(0).tolist(), "anomalies": grouped["anomalies"].fillna(0).tolist()}


@app.post("/api/kmeans")
def kmeans(k: int = 3, unit: Optional[str] = None):
    df = clean_df(load_default())
    if unit:
        df = df[df["unit_code"].astype(str) == unit]
    features = [c for c in ["total_pakai", "rata2_pakai_harian", "n_kerusakan", "riwayat_kerusakan_3bln"] if c in df]
    if len(df) < k or len(features) < 1:
        raise HTTPException(400, "Data atau fitur tidak cukup untuk clustering")
    X = df[features].apply(pd.to_numeric, errors="coerce").fillna(0)
    model = KMeans(n_clusters=k, random_state=42, n_init=10)
    labels = model.fit_predict(X)
    points = []
    for i, row in df.reset_index(drop=True).iterrows():
        points.append({"unit": str(row.get("unit_code", "")), "periode": str(row.get("periode"))[:10], "cluster": int(labels[i]), "usage": safe_float(row.get("total_pakai")), "damage": safe_float(row.get("n_kerusakan"))})
    sizes = pd.Series(labels).value_counts().sort_index().tolist()
    return {"features": features, "points": points, "sizes": sizes, "inertia": safe_float(model.inertia_), "k": k}


@app.post("/api/anomaly")
def anomaly(contamination: float = 0.08, unit: Optional[str] = None):
    df = clean_df(load_default())
    if unit:
        df = df[df["unit_code"].astype(str) == unit]
    features = [c for c in ["total_pakai", "rata2_pakai_harian", "std_pakai_harian", "n_kerusakan", "riwayat_kerusakan_3bln"] if c in df]
    if len(df) < 10:
        raise HTTPException(400, "Minimal 10 baris data")
    X = df[features].apply(pd.to_numeric, errors="coerce").fillna(0)
    model = IsolationForest(contamination=contamination, random_state=42)
    pred = model.fit_predict(X)
    score = -model.score_samples(X)
    rows = []
    for i, row in df.reset_index(drop=True).iterrows():
        if pred[i] == -1:
            rows.append({"unit": str(row.get("unit_code", "")), "periode": str(row.get("periode"))[:10], "usage": safe_float(row.get("total_pakai")), "damage": safe_float(row.get("n_kerusakan")), "score": safe_float(score[i])})
    rows.sort(key=lambda x: x["score"], reverse=True)
    return {"features": features, "count": len(rows), "rows": rows[:100]}


@app.post("/api/tfidf")
def tfidf(top_n: int = 20):
    df = clean_df(load_default())
    text_col = next((c for c in ["deskripsi_gabungan", "deskripsi"] if c in df), None)
    if not text_col:
        raise HTTPException(400, "Kolom deskripsi_gabungan atau deskripsi tidak ditemukan")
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
def model_api():
    df = clean_df(load_default())
    target = "target_breakdown_next_month"
    if target not in df:
        raise HTTPException(400, "Kolom target_breakdown_next_month tidak ditemukan")
    exclude = {target, "n_kerusakan_bulan_depan", "deskripsi_gabungan", "deskripsi", "periode", "unit_code", "tahun", "bulan"}
    numeric = [c for c in df.select_dtypes(include=["number", "bool"]).columns if c not in exclude]
    X = df[numeric].apply(pd.to_numeric, errors="coerce").fillna(0)
    y = pd.to_numeric(df[target], errors="coerce").fillna(0).astype(int)
    usable = y.notna()
    X, y = X[usable], y[usable]
    if y.nunique() < 2 or len(y) < 20:
        raise HTTPException(400, "Target atau jumlah data tidak cukup untuk pemodelan")
    stratify = y if y.value_counts().min() >= 2 else None
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=42, stratify=stratify)
    results = {}
    for name, estimator in [("Random Forest", RandomForestClassifier(n_estimators=200, random_state=42, class_weight="balanced", n_jobs=-1)), ("Logistic Regression", LogisticRegression(max_iter=1000, class_weight="balanced"))]:
        estimator.fit(X_train, y_train)
        pred = estimator.predict(X_test)
        proba = estimator.predict_proba(X_test)[:, 1] if hasattr(estimator, "predict_proba") else pred
        results[name] = {"accuracy": safe_float(accuracy_score(y_test, pred)), "precision": safe_float(precision_score(y_test, pred, zero_division=0)), "recall": safe_float(recall_score(y_test, pred, zero_division=0)), "f1": safe_float(f1_score(y_test, pred, zero_division=0)), "roc_auc": safe_float(roc_auc_score(y_test, proba)) if len(np.unique(y_test)) > 1 else 0.5}
    return {"features": numeric, "rows": len(df), "target": target, "metrics": results}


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

import json
import shutil
from pathlib import Path

import numpy as np
import pandas as np_pd
import pandas as pd

from backend.main import (
    anomaly,
    clean_df,
    kmeans,
    load_default,
    model_api,
    summary,
    tfidf,
    trends,
)

ROOT = Path(__file__).resolve().parent
STATIC_DATA = ROOT / "static" / "static-data"
STATIC_DATA.mkdir(parents=True, exist_ok=True)


def write_json(name, payload):
    (STATIC_DATA / name).write_text(
        json.dumps(payload, ensure_ascii=False, default=str),
        encoding="utf-8",
    )


def generate_demo_dataset():
    rng = np.random.default_rng(2026)
    rows = 600
    units = [f"DEMO-{i:03d}" for i in range(1, 13)]
    periods = []
    year, month = 2024, 1
    for _ in range(60):
        periods.append(f"{year:04d}-{month:02d}-01")
        month += 1
        if month == 13:
            year, month = year + 1, 1

    n_hari_tercatat = rng.integers(20, 31, rows)
    n_hari_off = rng.integers(0, 8, rows)
    total_pakai = rng.uniform(30, 320, rows).round(2)
    rata2_pakai_harian = (total_pakai / n_hari_tercatat).round(2)
    std_pakai_harian = rng.uniform(.15, 4.2, rows).round(2)
    total_ritase = rng.uniform(8, 180, rows).round(2)
    total_tonase = rng.uniform(20, 1050, rows).round(2)
    pct_hari_off = (n_hari_off / n_hari_tercatat).round(3)
    riwayat = rng.uniform(.1, 7.5, rows).round(2)

    risk = (
        0.012 * (total_pakai - 175)
        + 0.22 * riwayat
        + 1.8 * pct_hari_off
        + 0.16 * std_pakai_harian
        + rng.normal(0, 1.15, rows)
    )
    probability = 1 / (1 + np.exp(-risk + 0.15))
    target = (rng.random(rows) < probability).astype(int)
    flip = rng.random(rows) < 0.16
    target[flip] = 1 - target[flip]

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
    damage_rng = np.random.default_rng(2027)
    n_kerusakan = np.where(damage_rng.random(rows) < 0.35, damage_rng.integers(1, 4, rows), 0)
    descriptions = np.array([
        rng.choice(positive_descriptions) if n_kerusakan[i] else rng.choice(normal_descriptions)
        for i in range(rows)
    ])
    anomaly = (rng.random(rows) < (0.06 + 0.09 * probability)).astype(int)

    rows_per_period = rows // len(periods)
    row_periods = [periods[i // rows_per_period] for i in range(rows)]
    row_units = [
        units[(period_index * rows_per_period + offset) % len(units)]
        for period_index in range(len(periods))
        for offset in range(rows_per_period)
    ]
    df = pd.DataFrame({
        "unit_code": row_units,
        "periode": row_periods,
        "tahun": [int(period[:4]) for period in row_periods],
        "bulan": [int(period[5:7]) for period in row_periods],
        "total_pakai": total_pakai,
        "rata2_pakai_harian": rata2_pakai_harian,
        "std_pakai_harian": std_pakai_harian,
        "n_hari_tercatat": n_hari_tercatat,
        "n_hari_off": n_hari_off,
        "total_ritase": total_ritase,
        "total_tonase": total_tonase,
        "pct_hari_off": pct_hari_off,
        "n_kerusakan": n_kerusakan,
        "n_kerusakan_bulan_depan": target,
        "riwayat_kerusakan_3bln": riwayat,
        "target_breakdown_next_month": target,
        "is_anomaly": anomaly,
        "anomaly_score": np.where(anomaly, rng.uniform(.62, .98, rows), rng.uniform(.04, .48, rows)).round(4),
        "deskripsi_gabungan": descriptions,
        "deskripsi": descriptions,
        "is_synthetic": np.ones(rows, dtype=int),
        "is_imputed": np.zeros(rows, dtype=int),
    })
    df.to_csv(ROOT / "demo_dataset.csv", index=False)


def main():
    generate_demo_dataset()
    bundled_csv = ROOT / "demo_dataset.csv"
    if bundled_csv.exists():
        shutil.copyfile(bundled_csv, ROOT / "static" / "demo_dataset.csv")

    write_json("summary.json", summary())
    write_json("trends.json", trends())
    write_json("kmeans.json", kmeans(k=3))
    for cluster_count in range(2, 9):
        write_json(f"kmeans-{cluster_count}.json", kmeans(k=cluster_count))
    write_json("anomaly.json", anomaly(contamination=0.08))
    write_json("tfidf.json", tfidf(top_n=20))
    write_json("model.json", model_api())

    df = clean_df(load_default())
    if "unit_code" in df:
        for unit in sorted(df["unit_code"].dropna().astype(str).unique()):
            write_json(f"summary-{unit}.json", summary(unit=unit))
            write_json(f"trends-{unit}.json", trends(unit=unit))
            write_json(f"model-{unit}.json", model_api(unit=unit))
            write_json(f"anomaly-{unit}.json", anomaly(contamination=0.08, unit=unit))
            write_json(f"tfidf-{unit}.json", tfidf(top_n=20, unit=unit))
            for cluster_count in range(2, 9):
                write_json(
                    f"kmeans-{cluster_count}-{unit}.json",
                    kmeans(k=cluster_count, unit=unit),
                )
    if "unit_code" in df:
        df = df.drop(columns=[c for c in df.columns if c.startswith("tfidf_")], errors="ignore")
    write_json("data.json", json.loads(df.head(1000).to_json(orient="records", date_format="iso")))

    requests_path = ROOT / "data" / "requests.json"
    requests = json.loads(requests_path.read_text(encoding="utf-8")) if requests_path.exists() else []
    write_json("requests.json", {"requests": requests if isinstance(requests, list) else []})


if __name__ == "__main__":
    main()

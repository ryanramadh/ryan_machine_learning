import json
import shutil
from pathlib import Path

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


def main():
    write_json("summary.json", summary())
    write_json("trends.json", trends())
    write_json("kmeans.json", kmeans(k=3))
    write_json("anomaly.json", anomaly(contamination=0.08))
    write_json("tfidf.json", tfidf(top_n=20))
    write_json("model.json", model_api())

    df = clean_df(load_default())
    if "unit_code" in df:
        df = df.drop(columns=[c for c in df.columns if c.startswith("tfidf_")], errors="ignore")
    write_json("data.json", json.loads(df.head(1000).to_json(orient="records", date_format="iso")))

    requests_path = ROOT / "data" / "requests.json"
    requests = json.loads(requests_path.read_text(encoding="utf-8")) if requests_path.exists() else []
    write_json("requests.json", {"requests": requests if isinstance(requests, list) else []})

    bundled_csv = ROOT / "dataset_final_lengkap.csv"
    if bundled_csv.exists():
        shutil.copyfile(bundled_csv, ROOT / "static" / "dataset_final_lengkap.csv")


if __name__ == "__main__":
    main()

# Machine Learning Portal

Portal analitik untuk kerusakan unit yang menyediakan:
- Dashboard KPI, tren pemakaian, dan kerusakan
- K-Means clustering
- Deteksi anomali Isolation Forest
- TF-IDF deskripsi kerja
- Prediksi kerusakan bulan berikutnya dengan Random Forest dan Logistic Regression
- Unggah CSV dan unduh ringkasan hasil

## Jalankan lokal

```bash
pip install -r requirements.txt
python -m uvicorn backend.main:app --reload --port 8000
```

Buka `http://localhost:8000`.

## Upload data

The public portal uses `demo_dataset.csv`, a synthetic dataset for demonstration. Operational CSV files are excluded from the repository and Git history. Uploading a local CSV still requires the FastAPI server version.

## GitHub Pages

This repository includes a static GitHub Pages build. The public version contains only synthetic demonstration data. Every push to `main` runs `.github/workflows/deploy-pages.yml`, exports the ML results to `static/static-data`, and deploys the `static` directory.

GitHub Pages only serves the static dashboard. Interactive CSV upload and server-side request changes require the FastAPI server. On GitHub Pages, request entries are stored in the browser's `localStorage`.

In the GitHub repository, open **Settings > Pages**, set **Source** to **GitHub Actions**, and run or wait for the deployment workflow.

## Author

Ryan Ramadhani Handono - [GitHub](https://github.com/ryanramadh)

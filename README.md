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

To connect the live Pages dashboard to FastAPI:
1. Create a web service from this repository on Render using the included `render.yaml` blueprint. It serves the bundled synthetic demo dataset; public writes are disabled.
2. Copy the service URL and set the repository Actions variable `FASTAPI_BASE_URL` (Settings > Secrets and variables > Actions > Variables) to that URL without a trailing slash.
3. Run the `Deploy dashboard to GitHub Pages` workflow again. The frontend will then call FastAPI; with the variable unset it keeps using the static demo exports.

The Render free service may sleep when idle. Persistent data uploads and request changes require authentication and persistent storage; they are intentionally disabled for the public API template.

## Author

Ryan Ramadhani Handono - [GitHub](https://github.com/ryanramadh)

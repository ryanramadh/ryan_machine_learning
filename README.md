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

Pada first run, portal otomatis memakai `dataset_final_lengkap.csv` yang sudah ada di root proyek. Setelah upload, dataset aktif disimpan ke:

Unggah `dataset_final_lengkap.csv` atau gabungan data bulanan melalui halaman **Data**. API dapat juga membaca file dari:

```text
data/dataset_final_lengkap.csv
```

## GitHub Pages

This repository includes a static GitHub Pages build. Every push to `main` runs `.github/workflows/deploy-pages.yml`, exports the ML results to `static/static-data`, and deploys the `static` directory.

GitHub Pages only serves the static dashboard. Interactive CSV upload and server-side request changes require the FastAPI server. On GitHub Pages, request entries are stored in the browser's `localStorage`.

In the GitHub repository, open **Settings > Pages**, set **Source** to **GitHub Actions**, and run or wait for the deployment workflow.

## Author

Ryan Ramadhani Handono - [GitHub](https://github.com/ryanramadh)

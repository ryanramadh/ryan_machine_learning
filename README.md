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

Unggah `dataset_final_lengkap.csv` atau gabungan data bulanan melalui halaman **Data**. API dapat juga membaca file dari:

```text
data/dataset_final_lengkap.csv
```

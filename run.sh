PORT="${PORT:-8080}"
echo "Portal berjalan di http://localhost:${PORT}"
python -m uvicorn backend.main:app --host 0.0.0.0 --port "${PORT}"

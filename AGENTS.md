# Repository instructions

## Project

- FastAPI and scikit-learn portal for maintenance and machine-learning analysis.
- `backend/main.py` contains the API and ML endpoints.
- `static/` contains the GitHub Pages frontend and exported JSON data.
- `demo_dataset.csv` is the public demonstration dataset; never commit real operational data.

## Setup and validation

- Install dependencies with `pip install -r requirements.txt`.
- Run the local API with `python -m uvicorn backend.main:app --reload --port 8000`.
- Run `python export_static.py` before validating GitHub Pages data changes.
- Use `python -m compileall backend export_static.py` for a syntax check.
- Test API behavior with `curl http://localhost:8000/api/health` while the server is running.

## Coding guidelines

- Keep backend changes compatible with the existing FastAPI and scikit-learn patterns.
- Preserve the synthetic/public-data boundary. Do not expose confidential operational fields or credentials.
- Keep generated files in `static/static-data/` consistent with `export_static.py`.
- Make focused changes and run the smallest relevant validation command.

#!/bin/sh
set -e

echo "Checking demo seed data..."
cd /app
python seed.py --if-empty

echo "Starting FastAPI server on port ${PORT:-8000}..."
exec python -m uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --workers 1

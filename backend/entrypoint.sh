#!/bin/sh
set -e

echo "Checking demo seed data..."
cd /app
python seed.py --if-empty

echo "Starting FastAPI server..."
exec python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1

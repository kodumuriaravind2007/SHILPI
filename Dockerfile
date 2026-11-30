# Stage 1: Build React + Vite frontend
FROM node:20-alpine AS frontend-builder
WORKDIR /build
COPY frontend/package*.json ./
RUN npm ci --legacy-peer-deps
COPY frontend/ ./
RUN npm run build

# Stage 2: FastAPI backend + compiled SPA (Render & standalone container)
FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl gcc && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ ./
COPY --from=frontend-builder /build/dist /app/static

RUN mkdir -p /app/data /app/data/backups /app/data/uploads \
    && sed -i 's/\r$//' /app/entrypoint.sh \
    && chmod +x /app/entrypoint.sh \
    && cp /app/entrypoint.sh /entrypoint.sh

ENV DATABASE_URL=sqlite+aiosqlite:////app/data/changeorder.db \
    DATABASE_PATH=/app/data/changeorder.db \
    BACKUP_DIR=/app/data/backups \
    UPLOAD_DIR=/app/data/uploads \
    STATIC_DIR=/app/static \
    ALLOW_DEMO_LOGIN=true \
    PORT=8000

EXPOSE 8000 10000

ENTRYPOINT ["/entrypoint.sh"]

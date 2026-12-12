# ── Stage 1: build frontend ──────────────────────────────────────
FROM node:20-alpine AS frontend-builder
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm ci --ignore-scripts
COPY frontend/ .
RUN npm run build
# Output lands in /build/app/static (vite outDir: ../app/static)

# ── Stage 2: production image ─────────────────────────────────────
FROM python:3.11-slim
WORKDIR /app

# System deps (needed by cryptography / bcrypt)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libffi-dev gcc \
    && rm -rf /var/lib/apt/lists/*

# Python deps
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# App source
COPY app/ ./app/
COPY alembic/ ./alembic/
COPY alembic.ini .
COPY scripts/ ./scripts/

# Built frontend from stage 1
COPY --from=frontend-builder /build/app/static ./app/static/

# Entrypoint script
COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

EXPOSE 8080
ENTRYPOINT ["/docker-entrypoint.sh"]

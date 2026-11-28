# GeMAO en UN SEUL service : étape 1 compile le site (Node), étape 2 = API Python qui sert aussi ce site.
FROM node:22-alpine AS site
WORKDIR /site
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=site /site/dist /app/static
ENV STATIC_DIR=/app/static
# Render fournit $PORT ; 10000 par défaut en local
CMD ["sh", "-c", "uvicorn server:app --host 0.0.0.0 --port ${PORT:-10000}"]

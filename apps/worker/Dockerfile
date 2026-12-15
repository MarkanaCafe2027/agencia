# Worker de agentes (Paso 4.1). Se construye desde la raíz del repositorio
# (docker compose: context ".", dockerfile "apps/worker/Dockerfile") porque usa
# el paquete compartido packages/estilo de los workspaces de npm.
# Antes de la nube (Paso 10.3) fija la imagen por su huella: node:26-slim@sha256:...

FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY apps/worker/package.json apps/worker/
COPY packages/estilo/package.json packages/estilo/
RUN npm ci -w @agencia/worker -w @agencia/estilo --include-workspace-root=false
COPY packages/estilo packages/estilo
COPY apps/worker apps/worker
RUN npm run build -w @agencia/estilo && npm run build -w @agencia/worker

FROM node:26-slim
# FFmpeg arma los clips y el video; espeak-ng da las voces simuladas (Paso 8.1).
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg espeak-ng && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json .npmrc ./
COPY apps/worker/package.json apps/worker/
COPY packages/estilo/package.json packages/estilo/
RUN npm ci --omit=dev -w @agencia/worker -w @agencia/estilo --include-workspace-root=false
COPY --from=build /app/packages/estilo/dist packages/estilo/dist
COPY --from=build /app/apps/worker/dist apps/worker/dist
WORKDIR /app/apps/worker
USER node
CMD ["node", "dist/index.js"]

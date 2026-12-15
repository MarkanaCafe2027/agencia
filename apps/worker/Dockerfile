# Worker de agentes (Paso 4.1). Se construye desde la raíz del repositorio
# (docker compose: context ".", dockerfile "apps/worker/Dockerfile") porque usa
# el paquete compartido packages/estilo de los workspaces de npm.
# La imagen va fijada por su huella (Paso 10.3, D147); Dependabot la actualiza.

FROM node:26-slim@sha256:d1bc497dd8ceb2b022365a924f667bca16d1cfe64079911ede70f426a8346818 AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY apps/worker/package.json apps/worker/
COPY packages/estilo/package.json packages/estilo/
RUN npm ci -w @agencia/worker -w @agencia/estilo --include-workspace-root=false
COPY packages/estilo packages/estilo
COPY apps/worker apps/worker
RUN npm run build -w @agencia/estilo && npm run build -w @agencia/worker

FROM node:26-slim@sha256:d1bc497dd8ceb2b022365a924f667bca16d1cfe64079911ede70f426a8346818
# FFmpeg arma los clips y el video; espeak-ng da las voces simuladas (Paso 8.1).
# Antes, los parches de seguridad de Debian (D147).
RUN apt-get update && apt-get upgrade -y --no-install-recommends \
 && apt-get install -y --no-install-recommends ffmpeg espeak-ng && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json .npmrc ./
COPY apps/worker/package.json apps/worker/
COPY packages/estilo/package.json packages/estilo/
# npm se quita después de instalar: en ejecución no se usa (D147).
RUN npm ci --omit=dev -w @agencia/worker -w @agencia/estilo --include-workspace-root=false \
 && npm cache clean --force && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY --from=build /app/packages/estilo/dist packages/estilo/dist
COPY --from=build /app/apps/worker/dist apps/worker/dist
WORKDIR /app/apps/worker
USER node
CMD ["node", "dist/index.js"]

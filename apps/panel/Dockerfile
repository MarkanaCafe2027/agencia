# Panel (Paso 5.1). Se construye desde la raíz del repositorio
# (docker compose: context ".", dockerfile "apps/panel/Dockerfile") porque es un
# workspace de npm y la salida standalone de Next incluye lo que usa de la raíz.
# Antes de la nube (Paso 10.3) fija la imagen por su huella: node:26-slim@sha256:...

FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY apps/panel/package.json apps/panel/
COPY packages/estilo/package.json packages/estilo/
RUN npm ci -w @agencia/panel -w @agencia/estilo --include-workspace-root=false
COPY packages/estilo packages/estilo
COPY apps/panel apps/panel
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w @agencia/estilo && npm run build -w @agencia/panel

FROM node:26-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app/apps/panel/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/panel/.next/static ./apps/panel/.next/static
COPY --from=build --chown=node:node /app/apps/panel/public ./apps/panel/public
USER node
EXPOSE 8080
CMD ["node", "apps/panel/server.js"]

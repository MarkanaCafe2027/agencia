# Panel (Paso 5.1). Se construye desde la raíz del repositorio
# (docker compose: context ".", dockerfile "apps/panel/Dockerfile") porque es un
# workspace de npm y la salida standalone de Next incluye lo que usa de la raíz.
# La imagen va fijada por su huella (Paso 10.3, D147); Dependabot la actualiza.

FROM node:26-slim@sha256:d1bc497dd8ceb2b022365a924f667bca16d1cfe64079911ede70f426a8346818 AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY apps/panel/package.json apps/panel/
COPY packages/estilo/package.json packages/estilo/
RUN npm ci -w @agencia/panel -w @agencia/estilo --include-workspace-root=false
COPY packages/estilo packages/estilo
COPY apps/panel apps/panel
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w @agencia/estilo && npm run build -w @agencia/panel

FROM node:26-slim@sha256:d1bc497dd8ceb2b022365a924f667bca16d1cfe64079911ede70f426a8346818
# Parches de seguridad de Debian y sin npm: en ejecución no se usa (D147).
RUN apt-get update && apt-get upgrade -y --no-install-recommends && rm -rf /var/lib/apt/lists/* \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
WORKDIR /app
ENV NODE_ENV=production PORT=8080 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app/apps/panel/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/panel/.next/static ./apps/panel/.next/static
COPY --from=build --chown=node:node /app/apps/panel/public ./apps/panel/public
USER node
EXPOSE 8080
CMD ["node", "apps/panel/server.js"]

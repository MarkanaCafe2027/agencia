# Programador local (Paso 2.3, D146). Se construye desde la raíz del repositorio
# (docker compose: context ".", dockerfile "apps/programador/Dockerfile") para usar el
# package-lock.json de los workspaces. No se despliega en la nube.

FROM node:26-slim@sha256:d1bc497dd8ceb2b022365a924f667bca16d1cfe64079911ede70f426a8346818 AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY apps/programador/package.json apps/programador/
RUN npm ci -w @agencia/programador --include-workspace-root=false
COPY apps/programador apps/programador
RUN npm run build -w @agencia/programador

FROM node:26-slim@sha256:d1bc497dd8ceb2b022365a924f667bca16d1cfe64079911ede70f426a8346818
# Parches de seguridad de Debian (D147).
RUN apt-get update && apt-get upgrade -y --no-install-recommends && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json .npmrc ./
COPY apps/programador/package.json apps/programador/
# npm se quita después de instalar: en ejecución no se usa (D147).
RUN npm ci --omit=dev -w @agencia/programador --include-workspace-root=false \
 && npm cache clean --force && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY --from=build /app/apps/programador/dist apps/programador/dist
WORKDIR /app/apps/programador
USER node
CMD ["node", "dist/index.js"]

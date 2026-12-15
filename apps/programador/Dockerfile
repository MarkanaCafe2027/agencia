# Programador local (Paso 2.3, D146). Se construye desde la raíz del repositorio
# (docker compose: context ".", dockerfile "apps/programador/Dockerfile") para usar el
# package-lock.json de los workspaces. No se despliega en la nube.

FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY apps/programador/package.json apps/programador/
RUN npm ci -w @agencia/programador --include-workspace-root=false
COPY apps/programador apps/programador
RUN npm run build -w @agencia/programador

FROM node:26-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json .npmrc ./
COPY apps/programador/package.json apps/programador/
RUN npm ci --omit=dev -w @agencia/programador --include-workspace-root=false
COPY --from=build /app/apps/programador/dist apps/programador/dist
WORKDIR /app/apps/programador
USER node
CMD ["node", "dist/index.js"]

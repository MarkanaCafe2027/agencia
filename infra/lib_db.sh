#!/usr/bin/env bash
# Conexión a Cloud SQL para 08, 09 y 14 (Paso 12, D149). Se carga después de config.sh.
#   - Cloud SQL Auth Proxy en el puerto 5433 (12.1): si no está abierto y tienes
#     cloud-sql-proxy, lo abre y lo cierra al terminar.
#   - psql si lo tienes; si no, el del contenedor db de docker compose (no hace falta
#     instalar psql en Windows).
#   - Pide la clave de postgres una vez, sin mostrarla.

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
PUERTO="${PUERTO_PROXY:-5433}"

puerto_abierto() { (exec 3<>"/dev/tcp/127.0.0.1/$PUERTO") 2>/dev/null; }

if ! puerto_abierto; then
  command -v cloud-sql-proxy >/dev/null || falla "Abre Cloud SQL Auth Proxy en otra terminal: cloud-sql-proxy $CONEXION_SQL --port $PUERTO"
  cloud-sql-proxy "$CONEXION_SQL" --port "$PUERTO" >/dev/null 2>&1 &
  PROXY=$!
  trap 'kill $PROXY 2>/dev/null || true' EXIT
  for _ in $(seq 1 30); do puerto_abierto && break; sleep 1; done
  puerto_abierto || falla "Cloud SQL Auth Proxy no abrió el puerto $PUERTO."
fi

paso "Clave de postgres (la de 04_cloudsql.sh)"
pedir_clave CLAVE_POSTGRES "Clave de postgres"
export PGPASSWORD="$CLAVE_POSTGRES"
export PGOPTIONS="-c client_min_messages=warning"

# psql_nube BASE [opciones]: lee el SQL de la entrada estándar, en una sola transacción.
# (sslmode=disable es seguro: el proxy ya cifra la conexión hasta Cloud SQL.)
if command -v psql >/dev/null; then
  psql_nube() { psql "host=127.0.0.1 port=$PUERTO user=postgres dbname=$1 sslmode=disable" -q -v ON_ERROR_STOP=1 -1 "${@:2}" -f -; }
else
  docker compose version >/dev/null 2>&1 || falla "Necesitas psql o Docker (el contenedor db de docker compose)."
  psql_nube() {
    (cd "$RAIZ" && docker compose exec -T -e PGPASSWORD -e PGOPTIONS db \
      psql "host=host.docker.internal port=$PUERTO user=postgres dbname=$1 sslmode=disable" -q -v ON_ERROR_STOP=1 -1 "${@:2}" -f -)
  }
fi

sql_texto() { printf "'%s'" "${1//\'/\'\'}"; }


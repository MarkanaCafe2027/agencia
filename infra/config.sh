#!/usr/bin/env bash
# shellcheck disable=SC2034  # las variables las usan los scripts que cargan este archivo
# Lo común de los scripts de infra/ (Pasos 11 a 13, D149). Cada script hace `source` de este archivo.
#
# Uso:  PROYECTO=tu-id-de-proyecto bash infra/01_apis.sh
#       (REGION es southamerica-west1 si no la cambias).
#
# Reglas:
#   - Son idempotentes: antes de crear algo comprueban si ya existe.
#   - Ninguna clave va como argumento de un comando ni queda en el historial: se escriben con
#     `read -s` y viajan por la entrada estándar (stdin).

set -euo pipefail
# Orden y textos como en C (D153): con otra configuración regional, bash ordenaba distinto los
# scripts de db/sql/ (por ejemplo, «005_medios.sql» y «005_medios_permisos_…»).
export LC_ALL=C

: "${PROYECTO:?Falta PROYECTO: corre así  PROYECTO=tu-id-de-proyecto bash $0}"
REGION="${REGION:-southamerica-west1}"
INSTANCIA="${INSTANCIA:-agencia-db}"
CONEXION_SQL="$PROYECTO:$REGION:$INSTANCIA"
REPO="$REGION-docker.pkg.dev/$PROYECTO/agencia"
# Cloud Scheduler no existe en southamerica-west1 (Santiago): los horarios van en São Paulo y
# llaman a los trabajos de REGION. La hora sigue siendo la de Lima (D153).
REGION_PROGRAMADOR="${REGION_PROGRAMADOR:-southamerica-east1}"
# Solo Markana está activa; la consultora se prepara apagada (Paso 14). MARCAS_ACTIVAS acepta
# comas o espacios (markana,consultora); aquí queda con espacios y el panel la recibe con comas.
MARCAS="markana consultora"
MARCAS_ACTIVAS="$(tr ',' ' ' <<< "${MARCAS_ACTIVAS:-markana}" | xargs)"
TRABAJOS="plan metricas publicar tendencias rehacer"

GCLOUD="${GCLOUD:-gcloud}"

sa() { echo "$1@$PROYECTO.iam.gserviceaccount.com"; }
bucket() { echo "$PROYECTO-$1"; }

paso() { printf '\n== %s\n' "$*"; }
ok() { printf '   ✓ %s\n' "$*"; }
ya() { printf '   · %s (ya existía)\n' "$*"; }
falla() { printf '   ✗ %s\n' "$*" >&2; exit 1; }

g() { "$GCLOUD" --project="$PROYECTO" --quiet "$@"; }

# ¿Existe? Corre un `describe` sin mostrar nada.
existe() { g "$@" >/dev/null 2>&1; }

# pedir_clave VARIABLE "Texto": la pide dos veces sin mostrarla y la deja en VARIABLE.
pedir_clave() {
  local _var="$1" _texto="$2" _a _b
  while true; do
    IFS= read -r -s -p "   $_texto: " _a; echo >&2
    [ -n "$_a" ] || { echo "   No puede quedar vacía." >&2; continue; }
    IFS= read -r -s -p "   Repítela: " _b; echo >&2
    [ "$_a" = "$_b" ] && break
    echo "   No coinciden; prueba otra vez." >&2
  done
  printf -v "$_var" '%s' "$_a"
}

# pedir_clave_opcional VARIABLE "Texto": como pedir_clave, pero Enter la deja vacía.
pedir_clave_opcional() {
  local _var="$1" _texto="$2" _a
  IFS= read -r -s -p "   $_texto (Enter para saltar): " _a; echo >&2
  printf -v "$_var" '%s' "$_a"
}

# guardar_secreto NOMBRE VALOR CUENTA: crea el secreto (o le agrega una versión si
# REEMPLAZAR=1) y da acceso solo a esa cuenta de servicio. El valor viaja por stdin.
guardar_secreto() {
  local nombre="$1" valor="$2" cuenta="$3"
  if existe secrets describe "$nombre"; then
    if [ "${REEMPLAZAR:-0}" = "1" ]; then
      printf '%s' "$valor" | g secrets versions add "$nombre" --data-file=- >/dev/null
      ok "$nombre: nueva versión"
    else
      ya "$nombre"
    fi
  else
    printf '%s' "$valor" | g secrets create "$nombre" --replication-policy=automatic --data-file=- >/dev/null
    ok "$nombre"
  fi
  g secrets add-iam-policy-binding "$nombre" \
    --member="serviceAccount:$(sa "$cuenta")" --role=roles/secretmanager.secretAccessor >/dev/null
}

# Un único lector por secreto: devuelve los miembros con acceso, uno por línea.
lectores_de() {
  g secrets get-iam-policy "$1" \
    --flatten='bindings[].members' --filter='bindings.role=roles/secretmanager.secretAccessor' \
    --format='value(bindings.members)'
}

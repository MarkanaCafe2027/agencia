#!/usr/bin/env bash
# 14.1: la consultora preparada pero apagada (HU-34, D150). Crea sus secretos con valores de
# relleno (solo los que falten: si 07 u 08 ya guardaron uno real, no lo toca) y sus tres
# trabajos, consultora-plan, consultora-metricas y consultora-publicar, iguales a los de
# Markana pero con sa-worker-consultora y sus propios secretos. No crea programaciones en Cloud
# Scheduler ni da permiso de lanzarlos a nadie. Mientras la marca esté apagada (marca.reglas
# activa = false), el worker termina con MARCA_APAGADA sin tocar nada.
#
# Opcionales al correrlo: ETIQUETA (v1), OPENCODE_BASE_URL, VERTEX_REGION (us-central1).
source "$(dirname "$0")/config.sh"
source "$(dirname "$0")/lib_imagenes.sh"

M=consultora
OPENCODE_BASE_URL="${OPENCODE_BASE_URL:-https://opencode.ai/inference/go}"
VERTEX_REGION="${VERTEX_REGION:-us-central1}"
# Nunca reemplaza un secreto aquí: los valores reales se cargan con 07 y 08 (REEMPLAZAR=1).
# shellcheck disable=SC2034  # lo lee guardar_secreto (config.sh)
REEMPLAZAR=0

paso "Secretos de la consultora (relleno si faltan)"
# nombre|cuenta que lo lee
while IFS='|' read -r -u 3 nombre cuenta; do
  [ -n "$nombre" ] || continue
  # El relleno es aleatorio: no sirve para entrar a nada. Viaja por stdin, como las claves.
  guardar_secreto "$nombre" "relleno-$(od -An -tx1 -N12 /dev/urandom | tr -d ' \n')" "$cuenta"
done 3<<< "
$M-db-worker|sa-worker-$M
$M-db-panel|sa-panel
$M-opencode-key|sa-worker-$M
"

paso "Imágenes"
asegurar_imagenes

ENV="MARCA=$M,DB_NAME=$M,DB_USER=worker_$M,DB_HOST=/cloudsql/$CONEXION_SQL"
ENV+=",ALMACENAMIENTO=gcs,BUCKET=$(bucket $M),GOOGLE_CLOUD_PROJECT=$PROYECTO"
ENV+=",VERTEX_REGION=$VERTEX_REGION,OPENCODE_BASE_URL=$OPENCODE_BASE_URL,PUBLICAR_REAL=false"
SECRETOS="DB_PASS=$M-db-worker:latest,OPENCODE_KEY=$M-opencode-key:latest"

# trabajo|TAREA|memoria|cpu|tiempo|reintentos (como los de Markana)
TABLA="
plan|plan_semanal|2Gi|2|30m|1
metricas|metricas|1Gi|1|15m|1
publicar|publicar|1Gi|1|5m|0
"

paso "Trabajos de la consultora (sin programación)"
while IFS='|' read -r -u 3 t tarea mem cpu tiempo reint; do
  [ -n "$t" ] || continue
  j="$M-$t"
  accion=create; existe run jobs describe "$j" --region="$REGION" && accion=update
  g run jobs "$accion" "$j" --region="$REGION" \
    --image="$REPO/worker:$ETIQUETA" \
    --service-account="$(sa "sa-worker-$M")" \
    --set-cloudsql-instances="$CONEXION_SQL" \
    --set-env-vars="$ENV,TAREA=$tarea" \
    --set-secrets="$SECRETOS" \
    --memory="$mem" --cpu="$cpu" --task-timeout="$tiempo" --max-retries="$reint" >/dev/null
  [ "$accion" = create ] && ok "$j" || ok "$j (actualizado)"
done 3<<< "$TABLA"

echo
echo "   Sin programaciones en Cloud Scheduler. Para activarla, sigue los 7 pasos de Ajustes › Marca."
echo "   La clave real de modelos, cuando toque: SOLO=consultora REEMPLAZAR=1 PROYECTO=$PROYECTO bash infra/07_secretos.sh"
echo "   Comprueba el aislamiento con: PROYECTO=$PROYECTO bash infra/21_aislamiento.sh"

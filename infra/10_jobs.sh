#!/usr/bin/env bash
# 13.1 y 13.6: los 5 trabajos de Markana como Cloud Run Jobs (plan, metricas, publicar,
# tendencias y rehacer; corrección 7). Si ya existen, los actualiza con la misma configuración.
# Los de la consultora se crean en el Paso 14. D149.
#
# Opcionales al correrlo: ETIQUETA (v1), OPENCODE_BASE_URL, VERTEX_REGION (us-central1),
# IG_USER_ID y FB_PAGE_ID (IDs de Meta), PUBLICAR_REAL (true si existe el secreto de Instagram).
source "$(dirname "$0")/config.sh"
source "$(dirname "$0")/lib_imagenes.sh"

M=markana
OPENCODE_BASE_URL="${OPENCODE_BASE_URL:-https://opencode.ai/inference/go}"
VERTEX_REGION="${VERTEX_REGION:-us-central1}"

paso "Imágenes"
asegurar_imagenes

# Secretos que existen (los opcionales que no cargaste no se piden).
hay() { existe secrets describe "$1"; }
secretos() {
  local lista="DB_PASS=$M-db-worker:latest,OPENCODE_KEY=$M-opencode-key:latest" par
  for par in "$@"; do
    hay "${par#*=}" && lista+=",$par:latest"
  done
  echo "$lista"
}

if [ -z "${PUBLICAR_REAL:-}" ]; then
  if hay "$M-instagram"; then PUBLICAR_REAL=true; else PUBLICAR_REAL=false; fi
fi

ENV_COMUN="MARCA=$M,DB_NAME=$M,DB_USER=worker_$M,DB_HOST=/cloudsql/$CONEXION_SQL"
ENV_COMUN+=",ALMACENAMIENTO=gcs,BUCKET=$(bucket $M),GOOGLE_CLOUD_PROJECT=$PROYECTO"
ENV_COMUN+=",VERTEX_REGION=$VERTEX_REGION,OPENCODE_BASE_URL=$OPENCODE_BASE_URL,PUBLICAR_REAL=$PUBLICAR_REAL"
[ -n "${IG_USER_ID:-}" ] && ENV_COMUN+=",IG_USER_ID=$IG_USER_ID"
[ -n "${FB_PAGE_ID:-}" ] && ENV_COMUN+=",FB_PAGE_ID=$FB_PAGE_ID"

# D169: ElevenLabs habla en el plan y en rehacer (Otra voz, Otra música y la muestra de voz corren ahí).
MEDIOS="MARKANA_FLUX_KEY=$M-flux-key MARKANA_FAL_KEY=$M-fal-key MARKANA_RUNWAY_KEY=$M-runway-key MARKANA_ELEVENLABS_KEY=$M-elevenlabs-key MARKANA_KLING_KEY=$M-kling-key MARKANA_HIGGSFIELD_KEY=$M-higgsfield-key"
META="IG_TOKEN=$M-instagram FB_PAGE_TOKEN=$M-facebook"
TENDENCIAS="APIFY_TOKEN=$M-apify CLIMA_API_KEY=$M-clima"

# trabajo|TAREA|memoria|cpu|tiempo|reintentos|secretos extra
# plan y rehacer tienen 90 minutos: el Director conversa con su equipo, los modelos que razonan
# tardan más y su respuesta final puede tomar hasta 11 minutos por intento (D159, D160).
# shellcheck disable=SC2086
TABLA="
plan|plan_semanal|2Gi|2|90m|1|$(secretos $MEDIOS $TENDENCIAS)
metricas|metricas|1Gi|1|15m|1|$(secretos $META)
publicar|publicar|1Gi|1|5m|0|$(secretos $META)
tendencias|tendencias|1Gi|1|15m|1|$(secretos $TENDENCIAS)
rehacer|rehacer|2Gi|2|90m|0|$(secretos $MEDIOS)
"

paso "Trabajos de $M"
while IFS='|' read -r -u 3 t tarea mem cpu tiempo reint sec; do
  [ -n "$t" ] || continue
  j="$M-$t"
  accion=create; existe run jobs describe "$j" --region="$REGION" && accion=update
  g run jobs "$accion" "$j" --region="$REGION" \
    --image="$REPO/worker:$ETIQUETA" \
    --service-account="$(sa "sa-worker-$M")" \
    --set-cloudsql-instances="$CONEXION_SQL" \
    --set-env-vars="$ENV_COMUN,TAREA=$tarea" \
    --set-secrets="$sec" \
    --memory="$mem" --cpu="$cpu" --task-timeout="$tiempo" --max-retries="$reint" >/dev/null
  [ "$accion" = create ] && ok "$j" || ok "$j (actualizado)"
done 3<<< "$TABLA"

paso "Quién puede lanzar cada trabajo"
for t in plan metricas publicar tendencias; do
  g run jobs add-iam-policy-binding "$M-$t" --region="$REGION" \
    --member="serviceAccount:$(sa sa-scheduler)" --role=roles/run.invoker >/dev/null
done
ok "sa-scheduler: plan, metricas, publicar y tendencias"
# El panel lanza con variables propias (EJECUCION_ID, FEEDBACK_ID...): solo estos tres (D148).
for t in plan tendencias rehacer; do
  g run jobs add-iam-policy-binding "$M-$t" --region="$REGION" \
    --member="serviceAccount:$(sa sa-panel)" --role=roles/run.jobsExecutorWithOverrides >/dev/null
done
ok "sa-panel: plan, tendencias y rehacer"

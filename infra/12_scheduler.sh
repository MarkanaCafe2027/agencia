#!/usr/bin/env bash
# 13.5 y 13.6: los 4 horarios de Markana en hora de Lima, los mismos del programador local
# (apps/programador/src/horarios.ts, D146). Si ya existen, se actualizan. Viven en
# REGION_PROGRAMADOR (São Paulo): Cloud Scheduler no existe en Santiago (D153).
source "$(dirname "$0")/config.sh"

URL="https://run.googleapis.com/v2/projects/$PROYECTO/locations/$REGION/jobs"
SA_PROG="$(sa sa-scheduler)"

# nombre|horario|trabajo
HORARIOS="
markana-plan-lunes|0 7 * * 1|markana-plan
markana-metricas-diarias|0 6 * * *|markana-metricas
markana-publicar|*/5 * * * *|markana-publicar
markana-tendencias-domingo|0 20 * * 0|markana-tendencias
"

paso "Cloud Scheduler"
while IFS='|' read -r -u 3 nombre horario trabajo; do
  [ -n "$nombre" ] || continue
  accion=create; existe scheduler jobs describe "$nombre" --location="$REGION_PROGRAMADOR" && accion=update
  g scheduler jobs "$accion" http "$nombre" --location="$REGION_PROGRAMADOR" \
    --schedule="$horario" --time-zone="America/Lima" \
    --uri="$URL/$trabajo:run" --http-method=POST --oauth-service-account-email="$SA_PROG" >/dev/null
  [ "$accion" = create ] && ok "$nombre ($horario)" || ok "$nombre ($horario, actualizado)"
done 3<<< "$HORARIOS"

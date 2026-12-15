#!/usr/bin/env bash
# «Listo cuando» de 13.1 a 13.6. Solo lee: no cambia nada. Sale con 1 si algo falta.
# Lo que se prueba con el navegador (entrar con tu cuenta y con otra, forzar el horario y pedir
# alternativas desde el panel) queda para ti y Chrome.
source "$(dirname "$0")/config.sh"
set +e
FALLAS=0
si() { printf '   ✓ %s\n' "$*"; }
no() { printf '   ✗ %s\n' "$*"; FALLAS=$((FALLAS + 1)); }

paso "Trabajos de Markana"
for t in $TRABAJOS; do
  j="markana-$t"
  img=$(g run jobs describe "$j" --region="$REGION" --format='value(spec.template.spec.template.spec.containers[0].image)' 2>/dev/null)
  [ -n "$img" ] && si "$j ($img)" || no "$j no existe"
done
pol=$(g run jobs get-iam-policy markana-rehacer --region="$REGION" --format=json 2>/dev/null)
grep -q "jobsExecutorWithOverrides" <<< "$pol" && grep -q "sa-panel@" <<< "$pol" && si "el panel puede lanzar markana-rehacer" || no "el panel no puede lanzar markana-rehacer"

paso "Horarios"
for h in markana-plan-lunes markana-metricas-diarias markana-publicar markana-tendencias-domingo; do
  zona=$(g scheduler jobs describe "$h" --location="$REGION_PROGRAMADOR" --format='value(timeZone)' 2>/dev/null)
  [ "$zona" = America/Lima ] && si "$h (America/Lima)" || no "$h ${zona:+en $zona}"
done

paso "Panel"
url=$(g run services describe panel --region="$REGION" --format='value(status.url)' 2>/dev/null)
if [ -z "$url" ]; then no "el servicio panel no existe"; else
  si "panel en $url"
  vars=$(g run services describe panel --region="$REGION" --format=json 2>/dev/null)
  for v in '"AUTH_MODO"' '"iap"' '"LANZADOR"' '"cloudrun"' '"ALMACENAMIENTO"' '"gcs"' '"IAP_AUDIENCE"'; do
    grep -q "$v" <<< "$vars" || no "falta $v en las variables del panel"
  done
  codigo=$(curl -s -o /dev/null -w '%{http_code}' "$url/" 2>/dev/null)
  case "$codigo" in
    302|401|403) si "sin iniciar sesión no entra (HTTP $codigo)" ;;
    *) no "sin iniciar sesión respondió HTTP ${codigo:-?}: debería pedir tu cuenta" ;;
  esac
fi

echo
if [ "$FALLAS" = 0 ]; then echo "Paso 13 listo en la terminal. Falta probar con el navegador: tu cuenta entra, otra no, y forzar markana-plan-lunes."; else echo "Faltan $FALLAS cosas."; exit 1; fi

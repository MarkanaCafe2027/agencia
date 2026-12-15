#!/usr/bin/env bash
# 14.2: prueba de aislamiento de la consultora (HU-34, D150), y el «Listo cuando» del 14.1.
# Solo lee, salvo la prueba 1, que ejecuta consultora-plan a mano (con la marca apagada termina
# con MARCA_APAGADA sin tocar nada). Sale con 1 si algo falla. Repítela al activar la consultora
# (paso 7) y en el Paso 15.
#
# Necesita la clave de postgres (para contar filas de markana) y poder actuar como
# sa-worker-markana (rol Creador de tokens de cuenta de servicio sobre esa cuenta). Si no lo
# tienes, la prueba lo dice y te da el comando.
source "$(dirname "$0")/config.sh"
source "$(dirname "$0")/lib_db.sh"
set +e
FALLAS=0
si() { printf '   ✓ %s\n' "$*"; }
no() { printf '   ✗ %s\n' "$*"; FALLAS=$((FALLAS + 1)); }
denegado() { grep -qiE 'permission.?denied|PERMISSION_DENIED|403|does not have|permiso' <<< "$1"; }

M=consultora
SA_MARKANA="$(sa sa-worker-markana)"
como_markana() { g "$@" --impersonate-service-account="$SA_MARKANA"; }

paso "14.1: trabajos creados y sin programaciones"
for t in plan metricas publicar; do
  existe run jobs describe "$M-$t" --region="$REGION" && si "$M-$t existe" || no "falta el trabajo $M-$t (corre 20_consultora.sh)"
done
progs=$(g scheduler jobs list --location="$REGION_PROGRAMADOR" --format='value(name)' 2>/dev/null | grep -c "$M")
[ "$progs" = 0 ] && si "Cloud Scheduler no tiene nada de la consultora" || no "Cloud Scheduler tiene $progs programaciones de la consultora"

paso "Prueba 1: consultora-plan falla o no crea nada en markana"
conteo() { psql_nube markana -A -t <<< "select (select count(*) from ejecuciones) || '/' || (select count(*) from piezas);"; }
antes=$(conteo)
if [ -z "$antes" ]; then
  no "no pude contar las filas de markana"
else
  g run jobs execute "$M-plan" --region="$REGION" --wait >/dev/null 2>&1
  r=$?
  despues=$(conteo)
  resultado=$([ "$r" = 0 ] && echo "terminó bien" || echo "falló")
  [ "$antes" = "$despues" ] && si "$M-plan $resultado y markana sigue igual (ejecuciones/piezas: $antes)" ||
    no "markana cambió de $antes a $despues al ejecutar $M-plan"
fi

paso "Prueba 2: worker_markana no puede conectarse a la base consultora"
CLAVE_COMO=$(g secrets versions access latest --secret=markana-db-worker 2>/dev/null)
if [ -z "$CLAVE_COMO" ]; then
  no "no pude leer markana-db-worker para probar"
elif [ "$(psql_como worker_markana markana)" != 1 ]; then
  no "worker_markana tampoco entra a markana: la prueba no sirve (revisa su clave)"
else
  salida=$(psql_como worker_markana "$M")
  denegado "$salida" && si "worker_markana → $M: permiso denegado" || no "worker_markana → $M: ${salida:-entró}"
fi
CLAVE_COMO=""

paso "Prueba 3: sa-worker-markana no puede leer ningún secreto $M-*"
if ! como_markana secrets versions access latest --secret=markana-opencode-key >/dev/null 2>&1; then
  no "no puedes actuar como sa-worker-markana. Date el permiso y repite:"
  echo "      gcloud iam service-accounts add-iam-policy-binding $SA_MARKANA --member=user:TU_CORREO --role=roles/iam.serviceAccountTokenCreator"
else
  secretos=$( { printf '%s\n' "$M-db-worker" "$M-db-panel" "$M-opencode-key"; g secrets list --format='value(name)' 2>/dev/null | sed 's#.*/##' | grep "^$M-"; } | sort -u)
  for s in $secretos; do
    salida=$(como_markana secrets versions access latest --secret="$s" 2>&1 >/dev/null)
    if [ $? != 0 ] && denegado "$salida"; then si "$s: permiso denegado"; else no "$s: sa-worker-markana lo puede leer"; fi
  done
fi

paso "Prueba 4: el bucket de la consultora no tiene permisos para el worker de Markana"
politica=$(g storage buckets get-iam-policy "gs://$(bucket $M)" --format=json 2>/dev/null)
if [ -z "$politica" ]; then no "no pude leer los permisos de gs://$(bucket $M)"
elif grep -q "$SA_MARKANA" <<< "$politica"; then no "gs://$(bucket $M) da permisos a sa-worker-markana"
else si "gs://$(bucket $M) no nombra a sa-worker-markana"; fi
if como_markana storage ls "gs://$(bucket markana)" >/dev/null 2>&1; then
  salida=$(como_markana storage ls "gs://$(bucket $M)" 2>&1 >/dev/null)
  if [ $? != 0 ] && denegado "$salida"; then si "sa-worker-markana → gs://$(bucket $M): permiso denegado"; else no "sa-worker-markana puede listar gs://$(bucket $M)"; fi
else
  no "sa-worker-markana no lista ni su propio bucket: no puedes actuar como esa cuenta (mira la prueba 3)"
fi

echo
if [ "$FALLAS" = 0 ]; then echo "Paso 14 listo: los cuatro puntos se cumplen."; else echo "Faltan $FALLAS cosas."; exit 1; fi

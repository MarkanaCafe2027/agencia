#!/usr/bin/env bash
# 11.4: la instancia agencia-db (Postgres 16, Enterprise, la más pequeña), sus dos bases y la
# clave de postgres. Los usuarios de cada marca los crea 08_db_scripts.sh con SQL (D149).
source "$(dirname "$0")/config.sh"

# db-f1-micro es la configuración «Desarrollo» más pequeña (1 vCPU compartida). Cámbiala con TIER.
TIER="${TIER:-db-f1-micro}"

paso "Cloud SQL: $INSTANCIA"
if existe sql instances describe "$INSTANCIA"; then
  ya "$INSTANCIA"
else
  echo "   Crear la instancia tarda unos 10 minutos."
  # Copias a las 4:00 de Lima = 09:00 UTC (Lima no cambia de hora).
  g sql instances create "$INSTANCIA" \
    --database-version=POSTGRES_16 --edition=ENTERPRISE --tier="$TIER" \
    --region="$REGION" --availability-type=zonal \
    --storage-type=SSD --storage-size=10GB --storage-auto-increase \
    --backup-start-time=09:00 >/dev/null
  ok "$INSTANCIA ($TIER)"
  NUEVA=1
fi

for base in $MARCAS; do
  if existe sql databases describe "$base" --instance="$INSTANCIA"; then ya "base $base"; else
    g sql databases create "$base" --instance="$INSTANCIA" >/dev/null && ok "base $base"
  fi
done

if [ "${NUEVA:-0}" = "1" ] || [ "${REEMPLAZAR:-0}" = "1" ]; then
  echo "   Escribe la clave de postgres (genérala con tu gestor y guárdala ahí). gcloud la pide sin mostrarla:"
  "$GCLOUD" --project="$PROYECTO" sql users set-password postgres --instance="$INSTANCIA" --prompt-for-password
  ok "clave de postgres"
else
  ya "clave de postgres (para cambiarla: REEMPLAZAR=1)"
fi

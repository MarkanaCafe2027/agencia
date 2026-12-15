#!/usr/bin/env bash
# 11.3, parte 2: una cuenta de servicio por pieza y por marca. Cada una tendrá solo lo suyo.
# sa-cloudbuild es la del despliegue automático (13.4, D149).
source "$(dirname "$0")/config.sh"

paso "Cuentas de servicio"
crear() {
  if existe iam service-accounts describe "$(sa "$1")"; then ya "$1"; else
    g iam service-accounts create "$1" --display-name="$2" >/dev/null && ok "$1"
  fi
}
crear sa-panel "Panel web"
crear sa-worker-markana "Worker Markana"
crear sa-worker-consultora "Worker Consultora"
crear sa-scheduler "Programador"
crear sa-cloudbuild "Despliegue automático"

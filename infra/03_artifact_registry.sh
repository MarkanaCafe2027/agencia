#!/usr/bin/env bash
# 11.3, parte 3: el repositorio de imágenes «agencia».
source "$(dirname "$0")/config.sh"

paso "Artifact Registry"
if existe artifacts repositories describe agencia --location="$REGION"; then ya "agencia"; else
  g artifacts repositories create agencia --repository-format=docker --location="$REGION" \
    --description="Imágenes de la agencia" >/dev/null
  ok "agencia en $REGION"
fi
